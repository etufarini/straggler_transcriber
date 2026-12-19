/*
 * files.rs
 * Commit complete TXT exports on their destination filesystem. Only explicit
 * replacement may overwrite an existing entry, even under concurrent creation.
 */
use crate::Result;
use serde::{Deserialize, Serialize};
use std::{
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Conflict {
    Number,
    Ask,
    Replace,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Export {
    Saved(PathBuf),
    Conflict(PathBuf),
}

// Validate the final path, including any extension added after a system dialog.
fn validate(path: &Path) -> Result<()> {
    if !path.is_absolute()
        || !path
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("txt"))
    {
        return Err("Choose an absolute TXT destination.".into());
    }
    Ok(())
}

// Reuse the synced temporary file across collisions instead of rewriting its contents.
pub fn export(path: &Path, text: &str, policy: Conflict) -> Result<Export> {
    validate(path)?;
    if text.trim().is_empty() || text.len() > 32 * 1024 * 1024 {
        return Err("The transcription is empty or exceeds the export limit.".into());
    }
    let mut file =
        tempfile::NamedTempFile::new_in(path.parent().ok_or("Missing destination folder.")?)
            .map_err(|e| format!("Cannot prepare the export: {e}"))?;
    writeln!(file, "{}", text.trim_end())
        .and_then(|()| file.as_file().sync_all())
        .map_err(|e| format!("Cannot write the export: {e}"))?;
    if matches!(policy, Conflict::Replace) {
        file.persist(path)
            .map_err(|e| format!("Cannot save the export; previous data was kept: {e}"))?;
        return Ok(Export::Saved(path.into()));
    }
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or("Invalid TXT name.")?;
    let mut target = path.to_owned();
    for index in 2..=10001 {
        match file.persist_noclobber(&target) {
            Ok(_) => return Ok(Export::Saved(target)),
            Err(e) if e.error.kind() == ErrorKind::AlreadyExists => {
                if matches!(policy, Conflict::Ask) {
                    return Ok(Export::Conflict(target));
                }
                file = e.file;
                target = path.with_file_name(format!("{stem} ({index}).txt"));
            }
            Err(e) => return Err(format!("Cannot save the export: {}", e.error)),
        }
    }
    Err("Too many existing copies. Choose another name.".into())
}

// Limit external launches to existing regular text files, never shell commands.
pub fn open_export(path: &Path, reveal: bool) -> Result<()> {
    validate(path)?;
    if !path.symlink_metadata().is_ok_and(|info| info.is_file()) {
        return Err("The saved TXT is unavailable. Save another copy.".into());
    }
    let mut command = std::process::Command::new(if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    });
    if reveal && cfg!(target_os = "macos") {
        command.arg("-R");
    }
    #[cfg(target_os = "linux")]
    if reveal {
        let uri = url::Url::from_file_path(path).map_err(|_| "Invalid file path.")?;
        if std::process::Command::new("gdbus")
            .args([
                "call",
                "--session",
                "--dest",
                "org.freedesktop.FileManager1",
                "--object-path",
                "/org/freedesktop/FileManager1",
                "--method",
                "org.freedesktop.FileManager1.ShowItems",
                &format!("['{}']", uri.as_str().replace('\'', "%27")),
                "",
            ])
            .status()
            .is_ok_and(|s| s.success())
        {
            return Ok(());
        }
    }
    let target = if reveal && !cfg!(target_os = "macos") {
        path.parent().ok_or("Invalid folder.")?
    } else {
        path
    };
    if command
        .arg(target)
        .status()
        .map_err(|e| format!("Cannot open the saved item: {e}"))?
        .success()
    {
        Ok(())
    } else {
        Err("Cannot open the saved item.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    // Competing exports must never replace a file or return the same successful path.
    #[test]
    fn simultaneous_exports() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("two words.txt");
        std::fs::write(&path, "original").unwrap();
        assert!(
            matches!(export(&path,"ask",Conflict::Ask).unwrap(),Export::Conflict(p) if p==path)
        );
        std::thread::scope(|scope| {
            for _ in 0..3 {
                scope.spawn(|| {
                    assert!(matches!(
                        export(&path, "new", Conflict::Number).unwrap(),
                        Export::Saved(_)
                    ))
                });
            }
        });
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "original");
        for index in 2..=4 {
            assert_eq!(
                std::fs::read_to_string(folder.path().join(format!("two words ({index}).txt")))
                    .unwrap(),
                "new\n"
            );
        }
    }
}
