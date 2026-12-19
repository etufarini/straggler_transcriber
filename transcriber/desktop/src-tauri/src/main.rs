/*
 * main.rs
 * Adapt the native window to the testable runtime and resolve the integrated
 * Python engine from source during development or bundled resources in packages.
 */
#[cfg(all(feature = "native-tests", not(debug_assertions)))]
compile_error!("Native automation must not be included in release builds.");

use std::{path::PathBuf, sync::Arc};
use tauri::{ipc::Channel, Emitter, Manager, State};
use transcriber::{Engine, Request, Result, Runtime};

struct Application(Result<Arc<Runtime>>);

// Keep initialization failures visible in the window instead of silently exiting.
fn runtime(state: &State<'_, Application>) -> Result<Arc<Runtime>> {
    state.0.clone()
}

// Inspection shares the worker reservation and cannot overlap a transcription.
#[tauri::command]
async fn inspect_models(state: State<'_, Application>) -> Result<serde_json::Value> {
    let runtime = runtime(&state)?;
    tauri::async_runtime::spawn_blocking(move || runtime.inspect())
        .await
        .map_err(|e| e.to_string())?
}

// Forward one immutable request; progress belongs to this invocation's channel.
#[tauri::command]
async fn perform(
    request: Request,
    events: Channel<serde_json::Value>,
    state: State<'_, Application>,
) -> Result<serde_json::Value> {
    let runtime = runtime(&state)?;
    tauri::async_runtime::spawn_blocking(move || {
        runtime.perform(request, |message| {
            let _ = events.send(message);
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

// Signal the owned operation; the performing thread remains responsible for reaping.
#[tauri::command]
fn cancel_operation(state: State<'_, Application>) -> Result<()> {
    match &state.0 {
        Ok(runtime) => runtime.cancel(),
        Err(_) => Ok(()),
    }
}

// Await owned-child cleanup before the renderer destroys the native window.
#[tauri::command]
async fn shutdown(state: State<'_, Application>) -> Result<()> {
    let Ok(runtime) = &state.0 else {
        return Ok(());
    };
    let runtime = runtime.clone();
    tauri::async_runtime::spawn_blocking(move || runtime.shutdown())
        .await
        .map_err(|e| e.to_string())?
}

// Keep native automation isolated from personal preferences on both platforms.
#[tauri::command]
fn preferences(app: tauri::AppHandle, value: Option<String>) -> Result<Option<String>> {
    let directory = preference_directory(&app)?;
    let path = directory.join("preferences.json");
    if let Some(data) = value {
        use std::io::Write;
        std::fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
        let mut file = tempfile::NamedTempFile::new_in(directory).map_err(|e| e.to_string())?;
        file.write_all(data.as_bytes()).map_err(|e| e.to_string())?;
        file.persist(path).map_err(|e| e.to_string())?;
        return Ok(None);
    }
    match std::fs::read_to_string(path) {
        Ok(data) => Ok(Some(data)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

// Store only settings in the platform configuration directory.
fn preference_directory(app: &tauri::AppHandle) -> Result<PathBuf> {
    #[cfg(all(feature = "native-tests", debug_assertions))]
    if let Some(home) = std::env::var_os("TRANSCRIBER_TEST_CACHE") {
        return Ok(PathBuf::from(home).with_file_name("test-settings"));
    }
    app.path().app_config_dir().map_err(|e| e.to_string())
}

// Resolve storage outside the renderer and isolate automated runs from personal data.
#[tauri::command]
async fn archive(
    app: tauri::AppHandle,
    request: transcriber::archive::Command,
) -> Result<serde_json::Value> {
    if matches!(request, transcriber::archive::Command::Create { .. }) {
        let settings = preferences(app.clone(), None)?.unwrap_or_default();
        let enabled = serde_json::from_str::<serde_json::Value>(&settings)
            .is_ok_and(|value| value["history"] == true);
        if !enabled {
            return Err("Transcript history is off.".into());
        }
    }
    let directory = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("transcripts");
    #[cfg(all(feature = "native-tests", debug_assertions))]
    let directory = if let Some(home) = std::env::var_os("TRANSCRIBER_TEST_CACHE") {
        PathBuf::from(home).with_file_name("test-transcripts")
    } else {
        directory
    };
    tauri::async_runtime::spawn_blocking(move || transcriber::archive::execute(&directory, request))
        .await
        .map_err(|e| e.to_string())?
}

// Resolve the OS Documents directory only when explicitly selected.
#[tauri::command]
fn documents_folder(app: tauri::AppHandle) -> Result<PathBuf> {
    Ok(app
        .path()
        .document_dir()
        .map_err(|e| e.to_string())?
        .join("Straggler Transcriber"))
}

// Only create the managed Documents subfolder. A missing custom mount must fail.
#[tauri::command]
async fn save_transcript(
    app: tauri::AppHandle,
    path: PathBuf,
    text: String,
    policy: transcriber::files::Conflict,
) -> Result<transcriber::files::Export> {
    tauri::async_runtime::spawn_blocking(move || {
        if let Ok(folder) = documents_folder(app) {
            if path.parent() == Some(folder.as_path()) {
                std::fs::create_dir_all(folder)
                    .map_err(|e| format!("Cannot create the output folder: {e}"))?;
            }
        }
        transcriber::files::export(&path, &text, policy)
    })
    .await
    .map_err(|e| e.to_string())?
}

// Opening an editor or revealing an item must never block the webview.
#[tauri::command]
async fn open_export(path: PathBuf, reveal: bool) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || transcriber::files::open_export(&path, reveal))
        .await
        .map_err(|e| e.to_string())?
}

// Keep the About screen limited to project resources in the external browser.
#[tauri::command]
async fn project_page(guide: bool) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || {
        let url = if guide {
            "https://github.com/etufarini/straggler_transcriber/blob/main/transcriber/docs/guide.md"
        } else {
            "https://github.com/etufarini/straggler_transcriber"
        };
        let program = if cfg!(target_os = "macos") {
            "open"
        } else {
            "xdg-open"
        };
        if std::process::Command::new(program)
            .arg(url)
            .status()
            .map_err(|e| e.to_string())?
            .success()
        {
            Ok(())
        } else {
            Err("Cannot open the project page.".into())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// Folder opening is explicit and uses literal arguments without a shell.
#[tauri::command]
async fn open_model_folder(state: State<'_, Application>) -> Result<()> {
    let cache = runtime(&state)?.cache.clone();
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::create_dir_all(&cache).map_err(|e| e.to_string())?;
        let program = if cfg!(target_os = "macos") {
            "open"
        } else {
            "xdg-open"
        };
        let status = std::process::Command::new(program)
            .arg(cache)
            .status()
            .map_err(|e| format!("Cannot open the model folder: {e}"))?;
        if status.success() {
            Ok(())
        } else {
            Err("The model folder could not be opened.".into())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// Installed builds may only use the bundled engine; source fallback is debug-only.
fn engine(app: &tauri::App) -> Result<Engine> {
    #[cfg(all(feature = "native-tests", debug_assertions))]
    if let Some(worker) = std::env::var_os("TRANSCRIBER_TEST_WORKER") {
        return Ok(Engine {
            program: "python3".into(),
            arguments: vec![worker.to_string_lossy().into_owned()],
        });
    }
    let bundled = app
        .path()
        .resource_dir()
        .map_err(|e| e.to_string())?
        .join("engine/transcriber-engine");
    if bundled.is_file() {
        return Ok(Engine {
            program: bundled,
            arguments: vec![],
        });
    }
    #[cfg(debug_assertions)]
    {
        let directory = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../engine");
        let program = directory.join(".venv/bin/python");
        if !program.is_file() {
            return Err(
                "The internal Python environment is missing. Run npm ci from transcriber/desktop."
                    .into(),
            );
        }
        Ok(Engine {
            program,
            arguments: vec![directory.join("worker.py").to_string_lossy().into_owned()],
        })
    }
    #[cfg(not(debug_assertions))]
    Err("The bundled Python engine is missing. Reinstall the application.".into())
}

// Reuse the old macOS cache in place; other platforms use native application data.
fn cache_directory(app: &tauri::App) -> Result<PathBuf> {
    #[cfg(all(feature = "native-tests", debug_assertions))]
    if let Some(directory) = std::env::var_os("TRANSCRIBER_TEST_CACHE") {
        return Ok(directory.into());
    }
    #[cfg(target_os = "macos")]
    {
        let legacy =
            app.path().home_dir().map_err(|e| e.to_string())?.join(
                "Library/Application Support/faster_whisper_transcriber/models/faster-whisper",
            );
        if legacy.is_dir() {
            return Ok(legacy);
        }
    }
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("models/faster-whisper"))
}

// SIGTERM/interrupt cleanup does not depend on renderer callbacks or window focus.
fn watch_signals(handle: tauri::AppHandle, runtime: Arc<Runtime>) {
    tauri::async_runtime::spawn(async move {
        use tokio::signal::unix::{signal, SignalKind};
        let (Ok(mut terminate), Ok(mut interrupt)) = (
            signal(SignalKind::terminate()),
            signal(SignalKind::interrupt()),
        ) else {
            let _ = handle.emit(
                "shutdown-error",
                "Cannot register shutdown signal handlers.",
            );
            return;
        };
        tokio::select! { _ = terminate.recv() => {}, _ = interrupt.recv() => {} }
        let result = tauri::async_runtime::spawn_blocking(move || runtime.shutdown()).await;
        if matches!(result, Ok(Ok(()))) {
            handle.exit(0);
        } else {
            let _ = handle.emit(
                "shutdown-error",
                "The engine could not be stopped during shutdown.",
            );
        }
    });
}

// Verify exactly the installed resource lookup, with no source or development fallback.
fn check_package(context: &tauri::Context<tauri::Wry>) -> Result<()> {
    if context.assets().get(&"index.html".into()).is_none() {
        return Err("The embedded interface is missing.".into());
    }
    let resources =
        tauri::utils::platform::resource_dir(context.package_info(), &tauri::Env::default())
            .map_err(|error| error.to_string())?;
    let program = resources.join("engine/transcriber-engine");
    if !program.is_file() {
        return Err(format!(
            "The installed engine is missing at {}",
            program.display()
        ));
    }
    let temporary = tempfile::tempdir().map_err(|error| error.to_string())?;
    let runtime = Runtime::new(
        Engine {
            program,
            arguments: vec![],
        },
        temporary.path().join("models"),
    )?;
    let inspection = runtime.inspect()?;
    if inspection["models"]
        .as_object()
        .is_none_or(|models| models.values().any(|value| value != false))
    {
        return Err("The isolated packaged engine reported unexpected model availability.".into());
    }
    runtime.shutdown()?;
    println!(
        "Straggler Transcriber {}: embedded frontend and installed engine verified",
        env!("CARGO_PKG_VERSION")
    );
    Ok(())
}

// Register only narrow application commands; automation exists solely in debug tests.
fn main() {
    let context = tauri::generate_context!();
    if std::env::args().nth(1).as_deref() == Some("--check-package") {
        if let Err(error) = check_package(&context) {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    let builder = tauri::Builder::default().plugin(tauri_plugin_dialog::init());
    #[cfg(all(feature = "native-tests", debug_assertions))]
    let builder = builder
        .plugin(tauri_plugin_wdio_webdriver::init())
        .on_page_load(|view, payload| {
            // The driver can listen before WebKit has replaced its blank document.
            if view.label() == "main"
                && payload.url().scheme() != "about"
                && matches!(payload.event(), tauri::webview::PageLoadEvent::Finished)
            {
                eprintln!("Native test document loaded");
            }
        });
    let app = builder
        .setup(|app| {
            let runtime = engine(app)
                .and_then(|engine| Runtime::new(engine, cache_directory(app)?))
                .map(Arc::new);
            if let Ok(runtime) = &runtime {
                watch_signals(app.handle().clone(), runtime.clone());
            }
            app.manage(Application(runtime));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            inspect_models,
            perform,
            cancel_operation,
            shutdown,
            preferences,
            archive,
            documents_folder,
            project_page,
            open_export,
            save_transcript,
            open_model_folder
        ])
        .build(context)
        .expect("Could not start Straggler Transcriber");
    app.run(|handle, event| {
        if let tauri::RunEvent::ExitRequested { ref api, .. } = event {
            if let Ok(runtime) = &handle.state::<Application>().0 {
                if !runtime.can_exit() {
                    api.prevent_exit();
                    let _ = handle.emit("close-requested", ());
                }
            }
        }
        if let tauri::RunEvent::Exit = event {
            if let Ok(runtime) = &handle.state::<Application>().0 {
                let _ = runtime.shutdown();
            }
        }
    });
}
