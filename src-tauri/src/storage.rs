use serde::{de::DeserializeOwned, Serialize};
use std::fs;
use std::io::{Read, Write};
use std::path::PathBuf;

pub struct Storage {
    base_dir: PathBuf,
}

impl Storage {
    pub fn new() -> Self {
        let base = dirs::config_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("M-WA");
        Self { base_dir: base }
    }

    pub fn ensure_dirs(&self) -> Result<(), String> {
        let subdirs = ["setting", "notes"];
        for sub in &subdirs {
            let path = self.base_dir.join(sub);
            fs::create_dir_all(&path).map_err(|e| format!("Failed to create {}: {}", path.display(), e))?;
        }
        Ok(())
    }

    pub fn read_json<T: DeserializeOwned>(&self, rel_path: &str) -> Result<Option<T>, String> {
        let path = self.base_dir.join(rel_path);
        if !path.exists() {
            return Ok(None);
        }
        let content = fs::read_to_string(&path)
            .map_err(|e| format!("Failed to read {}: {}", path.display(), e))?;
        if content.trim().is_empty() {
            return Ok(None);
        }
        let data: T = serde_json::from_str(&content)
            .map_err(|e| format!("Failed to parse {}: {}", path.display(), e))?;
        Ok(Some(data))
    }

    pub fn write_json<T: Serialize>(&self, rel_path: &str, data: &T) -> Result<(), String> {
        let path = self.base_dir.join(rel_path);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create dir: {}", e))?;
        }
        let json = serde_json::to_string_pretty(data)
            .map_err(|e| format!("Failed to serialize: {}", e))?;
        fs::write(&path, json)
            .map_err(|e| format!("Failed to write {}: {}", path.display(), e))
    }

    pub fn remove_file(&self, rel_path: &str) -> Result<(), String> {
        let path = self.base_dir.join(rel_path);
        if path.exists() {
            fs::remove_file(&path)
                .map_err(|e| format!("Failed to remove {}: {}", path.display(), e))?;
        }
        Ok(())
    }

    pub fn reset_all(&self) -> Result<(), String> {
        if self.base_dir.exists() {
            fs::remove_dir_all(&self.base_dir)
                .map_err(|e| format!("Failed to reset data: {}", e))?;
        }
        self.ensure_dirs()
    }

    pub fn export_backup(&self, dest_path: &str) -> Result<String, String> {
        let dest = PathBuf::from(dest_path);
        let file = fs::File::create(&dest)
            .map_err(|e| format!("Failed to create backup file: {}", e))?;

        let mut zip = zip::ZipWriter::new(file);
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);

        self.add_dir_to_zip(&mut zip, &self.base_dir, &self.base_dir, &options)?;

        zip.finish().map_err(|e| format!("Failed to finalize zip: {}", e))?;
        Ok(dest.to_string_lossy().to_string())
    }

    fn add_dir_to_zip(
        &self,
        zip: &mut zip::ZipWriter<fs::File>,
        dir: &PathBuf,
        base: &PathBuf,
        options: &zip::write::SimpleFileOptions,
    ) -> Result<(), String> {
        if !dir.exists() {
            return Ok(());
        }
        let entries = fs::read_dir(dir)
            .map_err(|e| format!("Failed to read dir: {}", e))?;

        for entry in entries {
            let entry = entry.map_err(|e| format!("Dir entry error: {}", e))?;
            let path = entry.path();
            let rel = path
                .strip_prefix(base)
                .map_err(|e| format!("Strip prefix error: {}", e))?;
            let name = rel.to_string_lossy().replace('\\', "/");

            if path.is_dir() {
                zip.add_directory(&name, *options)
                    .map_err(|e| format!("Failed to add dir to zip: {}", e))?;
                self.add_dir_to_zip(zip, &path, base, options)?;
            } else {
                zip.start_file(&name, *options)
                    .map_err(|e| format!("Failed to start file in zip: {}", e))?;
                let mut f = fs::File::open(&path)
                    .map_err(|e| format!("Failed to open file: {}", e))?;
                let mut buf = Vec::new();
                f.read_to_end(&mut buf)
                    .map_err(|e| format!("Failed to read file: {}", e))?;
                zip.write_all(&buf)
                    .map_err(|e| format!("Failed to write to zip: {}", e))?;
            }
        }
        Ok(())
    }

    pub fn import_backup(&self, src_path: &str) -> Result<(), String> {
        let src = PathBuf::from(src_path);
        let file = fs::File::open(&src)
            .map_err(|e| format!("Failed to open backup: {}", e))?;

        let mut archive = zip::ZipArchive::new(file)
            .map_err(|e| format!("Failed to read zip: {}", e))?;

        for i in 0..archive.len() {
            let mut entry = archive
                .by_index(i)
                .map_err(|e| format!("Zip entry error: {}", e))?;

            let out_path = self.base_dir.join(entry.name().replace('/', "\\"));

            if entry.is_dir() {
                fs::create_dir_all(&out_path)
                    .map_err(|e| format!("Failed to create dir: {}", e))?;
            } else {
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent)
                        .map_err(|e| format!("Failed to create parent dir: {}", e))?;
                }
                let mut outfile = fs::File::create(&out_path)
                    .map_err(|e| format!("Failed to create file: {}", e))?;
                let mut buf = Vec::new();
                entry
                    .read_to_end(&mut buf)
                    .map_err(|e| format!("Failed to read zip entry: {}", e))?;
                outfile
                    .write_all(&buf)
                    .map_err(|e| format!("Failed to write file: {}", e))?;
            }
        }
        Ok(())
    }
}
