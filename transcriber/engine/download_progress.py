"""
download_progress.py
Translate the pinned Hub's snapshot counters into bounded worker progress events.
"""
from pathlib import Path
from threading import Lock
from time import monotonic


# Use file bytes for completion and independent network bytes for transfer speed.
def download_snapshot(repo_id, *, report, **options):
    from huggingface_hub import snapshot_download
    from huggingface_hub.utils.tqdm import tqdm

    plan = snapshot_download(repo_id, dry_run=True, **options)
    pending = [item.file_size for item in plan if item.will_download]
    total = sum(pending) if pending and all(pending) else None
    completed = received = 0
    first_sample = last_sample = baseline = None
    started = monotonic()
    lock = Lock()

    # Hub 2.4 exposes separate aggregate bars for file count, reconstruction and transfer.
    class SnapshotProgress(tqdm):
        # Suppress terminal rendering while retaining the Hub's named bar identity.
        def __init__(self, *args, **kwargs):
            self.counter = kwargs.get("name")
            kwargs["disable"] = True
            super().__init__(*args, **kwargs)

        # Serialize concurrent file callbacks and limit pipe traffic to five events per second.
        def update(self, n=1):
            nonlocal completed, received, first_sample, last_sample, baseline
            with lock:
                if self.counter == "huggingface_hub.snapshot_download":
                    completed = max(0, completed + int(n))
                elif self.counter == "huggingface_hub.snapshot_download.transfer":
                    received = max(0, received + int(n))
                else:
                    return
                now = monotonic()
                if last_sample is not None and now - last_sample < 0.2:
                    return
                last_sample = now
                # A resumed prefix must not inflate the estimate for remaining work.
                if first_sample is None or completed < baseline:
                    first_sample, baseline = now, completed
                size = total if total and completed <= total else None
                elapsed = now - first_sample
                eta = None
                if size and baseline < completed < size and elapsed >= 2:
                    eta = max(1, round((size - completed) * elapsed / (completed - baseline)))
                report("downloading", completed * 100 // size if size else None,
                       completedBytes=completed, totalBytes=size,
                       bytesPerSecond=round(received / (now - started)) if received and now - started >= 1 else None,
                       secondsLeft=eta)

    snapshot = Path(snapshot_download(repo_id, tqdm_class=SnapshotProgress, **options))
    report("verifying", None)
    for item in plan:
        file = snapshot / item.filename
        if not file.is_file() or (item.file_size is not None and file.stat().st_size != item.file_size):
            raise RuntimeError(f"Incomplete model file: {item.filename}")
    return snapshot
