use serde::Serialize;
use tauri::Manager;
use std::{fs, path::PathBuf};

#[derive(Serialize)]
struct DownloadResult { path: String, filename: String, bytes: usize }

#[tauri::command]
async fn download_file(app: tauri::AppHandle, url: String) -> Result<DownloadResult, String> {
    let parsed = url::Url::parse(&url).map_err(|e| e.to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" { return Err("Разрешены только HTTP и HTTPS ссылки".into()); }
    let response = reqwest::Client::new().get(parsed.clone()).send().await.map_err(|e| e.to_string())?;
    if !response.status().is_success() { return Err(format!("HTTP {}", response.status())); }
    let bytes = response.bytes().await.map_err(|e| e.to_string())?;
    let raw_name = parsed.path_segments().and_then(|mut s| s.next_back()).filter(|s| !s.is_empty()).unwrap_or("download.bin");
    let filename: String = raw_name.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' )).take(120).collect();
    let filename = if filename.is_empty() { "download.bin".to_string() } else { filename };
    let mut dir: PathBuf = app.path().app_data_dir().map_err(|e| e.to_string())?;
    dir.push("downloads");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut path = dir.join(&filename);
    if path.exists() {
        let stem = std::path::Path::new(&filename).file_stem().and_then(|s| s.to_str()).unwrap_or("download");
        let ext = std::path::Path::new(&filename).extension().and_then(|s| s.to_str()).unwrap_or("");
        let mut n = 1;
        loop { let candidate = dir.join(if ext.is_empty() { format!("{stem} ({n})") } else { format!("{stem} ({n}).{ext}") }); if !candidate.exists() { path = candidate; break; } n += 1; }
    }
    fs::write(&path, &bytes).map_err(|e| e.to_string())?;
    Ok(DownloadResult { path: path.to_string_lossy().to_string(), filename, bytes: bytes.len() })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![download_file])
        .run(tauri::generate_context!())
        .expect("error while running ELYTRA");
}
