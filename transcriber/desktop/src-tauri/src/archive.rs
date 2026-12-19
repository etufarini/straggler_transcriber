/*
 * archive.rs
 * Keep one private, versioned record per transcript. Only native code chooses
 * paths, timestamps and identifiers. Listing returns excerpts, never full texts.
 */
use crate::{Result, PRESETS};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    fs,
    io::{ErrorKind, Read},
    path::Path,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Metadata {
    title: String,
    description: String,
    tags: Vec<String>,
    favorite: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Recording {
    source_name: String,
    preset: String,
    language: String,
    duration: Option<u64>,
    text: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Entry {
    version: u8,
    id: String,
    created_at: u64,
    updated_at: u64,
    model: String,
    metadata: Metadata,
    recording: Recording,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase", deny_unknown_fields)]
pub enum Command {
    Create { recording: Recording },
    List { query: String },
    Read { id: String },
    Update { id: String, metadata: Metadata },
    Delete { id: String },
}

// A decimal identifier can never select a path outside the archive.
fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 32 && id.bytes().all(|b| b.is_ascii_digit())
}

// Reject damaged records and unsafe suggested filenames before displaying or writing.
fn validate(entry: &Entry) -> Result<()> {
    let m = &entry.metadata;
    let r = &entry.recording;
    if entry.version != 1
        || !valid_id(&entry.id)
        || entry.model.is_empty()
        || !matches!(r.language.as_str(), "it" | "en")
        || r.source_name.contains('/')
        || r.source_name.is_empty()
        || r.text.trim().is_empty()
        || r.text.len() > 32 * 1024 * 1024
        || m.title.trim().is_empty()
        || m.title.contains(['/', '\\'])
        || m.title.chars().any(char::is_control)
        || m.title.len() > 245
        || m.description.chars().count() > 1000
        || m.tags.len() > 20
        || m.tags
            .iter()
            .any(|tag| tag.trim().is_empty() || tag.chars().count() > 40 || tag.contains(','))
    {
        return Err("Invalid transcript. Use a short title without slashes and up to 20 tags of 40 characters each.".into());
    }
    Ok(())
}

// Check the identity inside the file as well as the directory entry.
fn read(root: &Path, id: &str) -> Result<Entry> {
    if !valid_id(id) {
        return Err("Invalid transcript ID.".into());
    }
    let path = root.join(format!("{id}.json"));
    if !path.symlink_metadata().is_ok_and(|meta| meta.is_file()) {
        return Err("Transcript unavailable.".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .and_then(|file| file.take(200 * 1024 * 1024).read_to_end(&mut bytes))
        .map_err(|e| e.to_string())?;
    let entry: Entry = serde_json::from_slice(&bytes).map_err(|_| "Unreadable transcript.")?;
    if entry.id != id {
        return Err("Mismatched transcript ID.".into());
    }
    validate(&entry)?;
    Ok(entry)
}

// Use the same filesystem for atomic replacement and never overwrite on creation.
fn write(root: &Path, entry: &Entry, create: bool) -> Result<Value> {
    validate(entry)?;
    fs::create_dir_all(root).map_err(|e| e.to_string())?;
    let mut file = tempfile::NamedTempFile::new_in(root).map_err(|e| e.to_string())?;
    serde_json::to_writer(&mut file, entry).map_err(|e| e.to_string())?;
    file.as_file().sync_all().map_err(|e| e.to_string())?;
    let path = root.join(format!("{}.json", entry.id));
    if create {
        file.persist_noclobber(path)
    } else {
        file.persist(path)
    }
    .map_err(|e| e.to_string())?;
    Ok(json!(entry.id))
}

// Search one record at a time so long transcripts stay out of list IPC responses.
fn list(root: &Path, query: &str) -> Result<Value> {
    let mut items = Vec::new();
    let mut skipped = 0;
    let query = query.trim().to_lowercase();
    for file in fs::read_dir(root).map_err(|e| e.to_string())? {
        let path = file.map_err(|e| e.to_string())?.path();
        if path.extension().is_none_or(|s| s != "json") {
            continue;
        }
        let id = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or_default();
        let Ok(mut entry) = read(root, id) else {
            skipped += 1;
            continue;
        };
        let m = &entry.metadata;
        if !query.is_empty()
            && ![&m.title, &m.description, &entry.recording.text]
                .into_iter()
                .chain(&m.tags)
                .any(|s| s.to_lowercase().contains(&query))
        {
            continue;
        }
        entry.recording.text = entry.recording.text.chars().take(180).collect();
        items.push(entry);
    }
    Ok(json!({"items":items,"skipped":skipped}))
}

// Serialize edits and deletion so a pending metadata change cannot recreate a deleted item.
pub fn execute(root: &Path, command: Command) -> Result<Value> {
    static LOCK: Mutex<()> = Mutex::new(());
    let _guard = LOCK.lock().map_err(|e| e.to_string())?;
    match root.symlink_metadata() {
        Ok(meta) if !meta.is_dir() => return Err("Invalid transcript directory.".into()),
        Err(e) if e.kind() == ErrorKind::NotFound && matches!(command, Command::List { .. }) => {
            return Ok(json!({"items":[],"skipped":0}))
        }
        Err(e) if e.kind() != ErrorKind::NotFound => return Err(e.to_string()),
        _ => (),
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    let millis = now.as_millis() as u64;
    match command {
        Command::List { query } => list(root, &query),
        Command::Read { id } => Ok(json!(read(root, &id)?)),
        Command::Create { recording } => {
            let presets: Value = serde_json::from_str(PRESETS).map_err(|e| e.to_string())?;
            let model = presets[&recording.preset]["model"]
                .as_str()
                .ok_or("Unknown preset.")?
                .to_owned();
            let (stem, ext) = recording
                .source_name
                .rsplit_once('.')
                .ok_or("Missing media extension.")?;
            if !matches!(ext.to_ascii_lowercase().as_str(), "mp3" | "mp4") {
                return Err("Invalid media extension.".into());
            }
            let mut title = stem
                .trim()
                .replace(|c: char| c.is_control() || c == '\\', "_");
            while title.len() > 245 {
                title.pop();
            }
            if title.is_empty() {
                title = "Transcript".into();
            }
            let metadata = Metadata {
                title,
                description: String::new(),
                tags: vec![],
                favorite: false,
            };
            write(
                root,
                &Entry {
                    version: 1,
                    id: now.as_nanos().to_string(),
                    created_at: millis,
                    updated_at: millis,
                    model,
                    metadata,
                    recording,
                },
                true,
            )
        }
        Command::Update { id, metadata } => {
            let mut entry = read(root, &id)?;
            entry.metadata = metadata;
            entry.updated_at = millis;
            write(root, &entry, false)
        }
        Command::Delete { id } => {
            read(root, &id)?;
            fs::remove_file(root.join(format!("{id}.json"))).map_err(|e| e.to_string())?;
            Ok(Value::Null)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Drive the same wire contract as the WebView, with no user application paths.
    fn request(root: &Path, value: Value) -> Result<Value> {
        execute(root, serde_json::from_value(value).unwrap())
    }

    // Searching beyond the preview and editing metadata must retain the complete original.
    #[test]
    fn lifecycle() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path().join("local transcripts");
        let text = format!("{} final sentence", "è".repeat(220));
        let recording = json!({"sourceName":"a b.MP4","language":"it","preset":"Standard","text":text,"duration":62});
        let id = request(&root, json!({"action":"create","recording":recording})).unwrap();
        fs::write(root.join("0.json"), "invalid").unwrap();
        let list = request(&root, json!({"action":"list","query":"FINAL"})).unwrap();
        assert_eq!(list["skipped"], 1);
        assert_eq!(list["items"][0]["metadata"]["title"], "a b");
        assert_eq!(list["items"][0]["recording"]["text"], "è".repeat(180));
        let update = json!({"action":"update","id":id,"metadata":{"title":"New name","description":"Notes","tags":["Meeting"],"favorite":true}});
        request(&root, update.clone()).unwrap();
        let mut bad = update;
        bad["metadata"]["title"] = json!("../other");
        assert!(request(&root, bad).is_err());
        let entry = request(&root, json!({"action":"read","id":id})).unwrap();
        assert_eq!(entry["recording"], recording);
        assert_eq!(entry["metadata"]["title"], "New name");
        assert_eq!(
            request(&root, json!({"action":"list","query":"meeting"})).unwrap()["items"][0]["id"],
            id
        );
        let export = folder.path().join("New name.txt");
        fs::write(&export, &text).unwrap();
        request(&root, json!({"action":"delete","id":id})).unwrap();
        assert_eq!(fs::read_to_string(export).unwrap(), text);
        assert!(request(&root, json!({"action":"read","id":id})).is_err());
        assert_eq!(fs::read_to_string(root.join("0.json")).unwrap(), "invalid");
    }

    // Reject links, untrusted identifiers and source paths before touching unrelated files.
    #[test]
    fn confinement() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path().join("archive");
        let target = folder.path().join("1.json");
        fs::write(&target, "keep").unwrap();
        fs::create_dir(&root).unwrap();
        std::os::unix::fs::symlink(&target, root.join("1.json")).unwrap();
        for id in ["../1", "1", ""] {
            assert!(request(&root, json!({"action":"delete","id":id})).is_err());
        }
        let create = json!({"action":"create","recording":{"sourceName":"/private/example.mp3","language":"en","preset":"Standard","text":"text"}});
        assert!(request(&root, create.clone()).is_err());
        assert_eq!(fs::read_to_string(&target).unwrap(), "keep");
        assert!(request(&target, create).is_err());
    }
}
