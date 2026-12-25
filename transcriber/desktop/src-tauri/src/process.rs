/*
 * process.rs
 * Drain both worker pipes with bounded memory and validate operation identity.
 * The monitor owns/reaps the child on success, failure, cancellation and shutdown.
 */
use crate::{Engine, Result};
use serde_json::Value;
use std::{
    collections::VecDeque,
    io::{BufRead, BufReader, Read, Write},
    os::unix::process::ExitStatusExt,
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};

const MAX_MESSAGE: u64 = 32 * 1024 * 1024;
const SIGKILL: i32 = 9;
struct OwnedChild(Child);

impl Drop for OwnedChild {
    // Child::drop alone leaves a running process; always terminate and reap our child.
    fn drop(&mut self) {
        if !matches!(self.0.try_wait(), Ok(Some(_))) {
            let _ = self.0.kill();
        }
        let _ = self.0.wait();
    }
}

// Allow extra time for the inference runtime to unload after sending a transcript.
pub fn execute(
    engine: &Engine,
    request: &Value,
    cancelled: &AtomicBool,
    progress: impl FnMut(Value),
) -> Result<Value> {
    let exit_timeout = if request["action"] == "transcribe" {
        Duration::from_secs(30)
    } else {
        Duration::from_secs(5)
    };
    run_worker(engine, request, cancelled, progress, exit_timeout)
}

// Use literal arguments, drain stderr independently, and join readers after reaping.
fn run_worker(
    engine: &Engine,
    request: &Value,
    cancelled: &AtomicBool,
    mut progress: impl FnMut(Value),
    exit_timeout: Duration,
) -> Result<Value> {
    let child = Command::new(&engine.program).args(&engine.arguments)
        .env("PYTHONUNBUFFERED", "1").env("HF_HUB_DISABLE_TELEMETRY", "1")
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn()
        .map_err(|e| format!("Cannot start the internal Python engine: {e}. Run npm ci during development or reinstall the application."))?;
    let mut child = OwnedChild(child);
    let mut stdin = child
        .0
        .stdin
        .take()
        .ok_or("The worker input pipe is unavailable.")?;
    serde_json::to_writer(&mut stdin, request).map_err(|e| e.to_string())?;
    writeln!(stdin).map_err(|e| e.to_string())?;
    drop(stdin);
    let stdout = child
        .0
        .stdout
        .take()
        .ok_or("The worker output pipe is unavailable.")?;
    let mut stderr = child
        .0
        .stderr
        .take()
        .ok_or("The worker log pipe is unavailable.")?;
    let (sender, receiver) = mpsc::sync_channel(8);
    let output_reader = thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        loop {
            let mut line = Vec::new();
            let result = reader
                .by_ref()
                .take(MAX_MESSAGE + 1)
                .read_until(b'\n', &mut line);
            let message = match result {
                Ok(0) => break,
                Ok(_) if line.len() as u64 > MAX_MESSAGE => {
                    Err("Worker message exceeds the size limit.".into())
                }
                Ok(_) => serde_json::from_slice::<Value>(&line)
                    .map_err(|e| format!("Invalid worker output: {e}")),
                Err(error) => Err(format!("Cannot read worker output: {error}")),
            };
            if sender.send(message).is_err() {
                break;
            }
        }
    });
    let logs = Arc::new(Mutex::new(VecDeque::new()));
    let captured = logs.clone();
    let log_reader = thread::spawn(move || {
        let mut buffer = [0; 4096];
        while let Ok(size) = stderr.read(&mut buffer) {
            if size == 0 {
                break;
            }
            if let Ok(mut bytes) = captured.lock() {
                bytes.extend(&buffer[..size]);
                while bytes.len() > 32768 {
                    bytes.pop_front();
                }
            }
        }
    });
    let result = monitor(
        &mut child.0,
        request,
        cancelled,
        &receiver,
        &mut progress,
        exit_timeout,
    );
    // Release backpressure before joining the stdout reader after a protocol failure.
    drop(receiver);
    drop(child);
    let readers = output_reader.join().and(log_reader.join());
    if readers.is_err() {
        return Err("A worker pipe reader failed.".into());
    }
    if cancelled.load(Ordering::Relaxed) {
        return Err("Operation cancelled.".into());
    }
    result.map_err(|error| {
        let bytes: Vec<u8> = logs
            .lock()
            .map(|bytes| bytes.iter().copied().collect())
            .unwrap_or_default();
        let logs = String::from_utf8_lossy(&bytes);
        if logs.trim().is_empty() || error == "Operation cancelled." {
            error
        } else {
            format!("{error}\n{}", logs.trim())
        }
    })
}

// Drain to EOF even after a timeout so later output still invalidates the transcript.
fn monitor(
    child: &mut Child,
    request: &Value,
    cancelled: &AtomicBool,
    receiver: &mpsc::Receiver<Result<Value>>,
    progress: &mut impl FnMut(Value),
    exit_timeout: Duration,
) -> Result<Value> {
    let started = Instant::now();
    let mut terminal = None;
    let mut terminal_at = None;
    let mut killed_after_timeout = false;
    let mut closed = false;
    loop {
        if cancelled.load(Ordering::Relaxed) {
            return Err("Operation cancelled.".into());
        }
        if request["action"] == "inspect" && started.elapsed() > Duration::from_secs(30) {
            return Err("Model inspection timed out.".into());
        }
        if terminal_at.is_some_and(|time: Instant| time.elapsed() >= exit_timeout) {
            if request["action"] != "transcribe" {
                return Err("The worker did not exit after its result.".into());
            }
            if child.try_wait().map_err(|e| e.to_string())?.is_none() {
                child
                    .kill()
                    .map_err(|e| format!("Cannot stop the worker: {e}"))?;
                killed_after_timeout = true;
            }
            terminal_at = None;
        }
        match receiver.recv_timeout(Duration::from_millis(30)) {
            Ok(message) => {
                let message = message?;
                if message["version"] != 1 || message["id"] != request["id"] {
                    return Err("Worker protocol version or operation identifier mismatch.".into());
                }
                if terminal.is_some() {
                    return Err("The worker sent output after its terminal result.".into());
                }
                match message["event"].as_str() {
                    Some("progress") => {
                        if request["action"] == "download" {
                            validate_download_progress(&message)?;
                        }
                        progress(message)
                    }
                    Some("result") => {
                        validate_result(request, &message)?;
                        if message.get("workerExitTimedOut").is_some() {
                            return Err("The worker sent a reserved result field.".into());
                        }
                        terminal = Some(message);
                        terminal_at = Some(Instant::now());
                        if request["action"] == "transcribe" {
                            progress(serde_json::json!({
                                "version": 1, "id": request["id"], "event": "progress",
                                "phase": "finalizing", "percent": null
                            }));
                        }
                    }
                    Some("error") => {
                        return Err(message["message"]
                            .as_str()
                            .unwrap_or("The worker failed.")
                            .to_owned())
                    }
                    _ => return Err("The worker sent an unknown event.".into()),
                }
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => closed = true,
            Err(mpsc::RecvTimeoutError::Timeout) => {}
        }
        if closed {
            if let Some(exit) = child.try_wait().map_err(|e| e.to_string())? {
                if killed_after_timeout && exit.signal() == Some(SIGKILL) {
                    if let Some(mut transcript) = terminal {
                        transcript["workerExitTimedOut"] = Value::Bool(true);
                        return Ok(transcript);
                    }
                }
                if !exit.success() {
                    return Err(format!("The internal engine exited ({exit})."));
                }
                return terminal
                    .ok_or_else(|| "The internal engine exited without a result.".into());
            }
            thread::sleep(Duration::from_millis(10));
        }
    }
}

// Exercise the real child and both pipes with a short deadline for synthetic hangs.
#[cfg(test)]
fn run_fixture(mode: &str, action: &str, cancel_on_result: bool) -> Result<Value> {
    let worker =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/worker.py");
    let engine = Engine {
        program: "python3".into(),
        arguments: vec![worker.to_string_lossy().into_owned(), mode.into()],
    };
    let request = serde_json::json!({"version": 1, "id": 1, "action": action});
    let cancelled = AtomicBool::new(false);
    run_worker(
        &engine,
        &request,
        &cancelled,
        |message| {
            if cancel_on_result && message["phase"] == "finalizing" {
                cancelled.store(true, Ordering::Relaxed);
            }
        },
        Duration::from_millis(200),
    )
}

// Only an owned, timed-out transcription can produce a manual recovery preview.
#[test]
fn recovers_only_valid_transcripts_after_timeout() {
    let normal = run_fixture("normal", "transcribe", false).unwrap();
    assert!(normal.get("workerExitTimedOut").is_none());
    let recovered = run_fixture("post-result-hang", "transcribe", false).unwrap();
    assert_eq!(recovered["text"], "Native fixture transcription.");
    assert_eq!(recovered["workerExitTimedOut"], true);
    assert_eq!(
        run_fixture("post-result-hang", "transcribe", true).unwrap_err(),
        "Operation cancelled."
    );
    assert!(run_fixture("post-result-hang", "download", false)
        .unwrap_err()
        .contains("did not exit"));
    for (mode, error) in [
        ("duplicate", "after its terminal result"),
        ("post-result-crash", "engine exited"),
        ("invalid-result", "invalid result"),
        ("spoof-timeout", "reserved result field"),
        ("wrong-id", "identifier mismatch"),
    ] {
        assert!(
            run_fixture(mode, "transcribe", false)
                .unwrap_err()
                .contains(error),
            "{mode}"
        );
    }
}

// Only forward consistent counters. A missing total cannot imply a percentage.
fn validate_download_progress(message: &Value) -> Result<()> {
    let invalid = || "Invalid download progress.".to_string();
    let percent = &message["percent"];
    match message["phase"].as_str() {
        Some("preparing" | "verifying") if percent.is_null() => Ok(()),
        Some("downloading") => {
            let done = message["completedBytes"].as_u64().ok_or_else(invalid)?;
            let total = &message["totalBytes"];
            for key in ["bytesPerSecond", "secondsLeft"] {
                if !message[key].is_null() && message[key].as_u64().is_none() {
                    return Err(invalid());
                }
            }
            if total.is_null() && percent.is_null() && message["secondsLeft"].is_null() {
                return Ok(());
            }
            let size = total.as_u64().ok_or_else(invalid)?;
            if size == 0
                || done > size
                || percent.as_u64() != Some(done.checked_mul(100).ok_or_else(invalid)? / size)
            {
                return Err(invalid());
            }
            Ok(())
        }
        _ => Err(invalid()),
    }
}

// Do not pass incomplete or mistyped terminal data into renderer configuration.
fn validate_result(request: &Value, message: &Value) -> Result<()> {
    let valid = match request["action"].as_str() {
        Some("inspect") => serde_json::from_str::<Value>(crate::PRESETS)
            .map_err(|error| error.to_string())?
            .as_object()
            .is_some_and(|presets| {
                presets
                    .keys()
                    .all(|name| message["models"][name].is_boolean())
            }),
        Some("download") => message["available"] == true,
        Some("transcribe") => {
            message["text"]
                .as_str()
                .is_some_and(|text| !text.trim().is_empty())
                && message.get("duration").is_none_or(Value::is_u64)
                && message
                    .get("replacedAudioMs")
                    .is_none_or(|value| matches!(value.as_u64(), Some(1..=500)))
        }
        _ => false,
    };
    if valid {
        Ok(())
    } else {
        Err("The worker returned an incomplete or invalid result.".into())
    }
}

// Keep older clean results valid and reject malformed recovery data at the pipe boundary.
#[test]
fn validates_replaced_audio_duration() {
    use serde_json::json;
    let request = json!({"action": "transcribe"});
    let mut result = json!({"text": "Test", "duration": 60});
    assert!(validate_result(&request, &result).is_ok());
    for ms in [1, 21, 500] {
        result["replacedAudioMs"] = json!(ms);
        assert!(validate_result(&request, &result).is_ok());
    }
    for invalid in [
        json!(null),
        json!("21"),
        json!(1.5),
        json!(-1),
        json!(0),
        json!(501),
    ] {
        result["replacedAudioMs"] = invalid;
        assert!(validate_result(&request, &result).is_err());
    }
}
