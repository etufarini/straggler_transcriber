"""
cohere_engine.py

Resolve pinned Transcribe 2 revisions and process local audio in bounded
inference batches. Inspection never imports PyTorch or loads model weights.
"""

import json
from pathlib import Path
import platform
import sys

# Pin the revision and exact weight size together for each independent cache entry.
MODELS = {
    "cohere-transcribe-2.0-nano": ("d99838e261282b5198596c33d7a106ca66230ff0", 912147414),
    "cohere-transcribe-2.0": ("e7a14c47621a0b2f905fe22e42f601ac0e218201", 4294823566),
}
FILES = (
    "config.json", "generation_config.json", "processor_config.json",
    "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json",
    "alignment_tokenizer/tokenizer.json", "alignment_tokenizer/tokenizer_config.json",
    "chat_template.jinja", "model.safetensors",
)
INTEL_MAC = sys.platform == "darwin" and platform.machine() == "x86_64"


# Require the complete pinned snapshot, including the processor's second tokenizer.
def complete(snapshot: Path, weight_bytes: int) -> bool:
    try:
        for name in FILES:
            file = snapshot / name
            if not file.is_file() or file.stat().st_size == 0:
                return False
            if name.endswith(".json") and not isinstance(json.loads(file.read_bytes()), dict):
                return False
        return (snapshot / "model.safetensors").stat().st_size == weight_bytes
    except (ValueError, OSError):
        return False


# Restrict downloads to public inference assets. Keep inspection offline.
def snapshot_path(model_name: str, cache: Path, *, download: bool = False) -> Path | None:
    from huggingface_hub import snapshot_download
    from huggingface_hub.errors import LocalEntryNotFoundError

    if INTEL_MAC:
        raise RuntimeError("Cohere Transcribe 2 requires Linux or Apple silicon.")
    revision, weight_bytes = MODELS[model_name]
    try:
        snapshot = Path(snapshot_download(
            f"CohereLabs/{model_name}", revision=revision, cache_dir=str(cache), token=False,
            allow_patterns=list(FILES), local_files_only=not download,
        ))
    except (LocalEntryNotFoundError, FileNotFoundError):
        if download:
            raise
        return None
    return snapshot if complete(snapshot, weight_bytes) else None


# Allow the frozen runtime to verify lazy imports without opening a model.
def runtime():
    try:
        import torch
        from transformers.models.cohere_asr_v2.modeling_cohere_asr_v2 import CohereAsrV2ForConditionalGeneration
        from transformers.models.cohere_asr_v2.processing_cohere_asr_v2 import CohereAsrV2Processor
        from transformers.models.cohere_asr.feature_extraction_cohere_asr import CohereAsrFeatureExtractor
    except ImportError as error:
        raise RuntimeError(f"Cohere Transcribe 2 dependencies are missing: {error}") from error

    return torch, CohereAsrV2Processor, CohereAsrV2ForConditionalGeneration, CohereAsrFeatureExtractor


# Use the built-in processor and model, never Hub-provided code.
def load_model(snapshot: Path):
    torch, processor_class, model_class, _ = runtime()
    processor = processor_class.from_pretrained(snapshot, local_files_only=True)
    model = model_class.from_pretrained(
        snapshot, local_files_only=True, dtype=torch.float32
    ).eval()
    return processor, model


# Keep the processor's quiet boundaries without batching an entire recording in RAM.
def transcribe(audio, snapshot: Path, language: str, cancel_check, progress_callback) -> str:
    if language not in ("it", "en"):
        raise ValueError("Choose Italian or English.")
    if cancel_check and cancel_check():
        raise InterruptedError("Transcription cancelled.")
    if not audio.size:
        return ""
    processor, model = load_model(snapshot)
    import torch

    if progress_callback:
        progress_callback(0)
    parts = []
    consumed = 0
    last_percent = 0
    with torch.inference_mode():
        # This pinned extractor returns contiguous views. The public processor
        # would pad and run every chunk simultaneously, including multi-hour files.
        chunks = processor.feature_extractor._split_audio_chunks_energy(torch.from_numpy(audio))
        for chunk in chunks:
            if cancel_check and cancel_check():
                raise InterruptedError("Transcription cancelled.")
            if chunk.any():
                inputs = processor.apply_transcription_request(
                    chunk.numpy(), language=language, transcript_mode="verbatim", return_tensors="pt"
                )
                output = model.generate(**inputs, do_sample=False)
                text = processor.decode(
                    output, skip_special_tokens=True, audio_chunk_index=inputs["audio_chunk_index"]
                )[0].strip()
                if text:
                    parts.append(text)
            if cancel_check and cancel_check():
                raise InterruptedError("Transcription cancelled.")
            consumed += len(chunk)
            percent = consumed * 100 // audio.size
            if progress_callback and percent > last_percent:
                progress_callback(percent)
                last_percent = percent
    return "\n".join(parts)
