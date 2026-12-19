use serde::Serialize;
use tauri::Manager;
use std::{fs, path::PathBuf, time::Duration};

#[derive(Serialize)]
struct DownloadResult { path: String, filename: String, bytes: usize }

fn safe_filename(raw: &str) -> String {
    let cleaned: String = raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ' '))
        .take(120).collect();
    let cleaned = cleaned.trim().trim_matches('.');
    if cleaned.is_empty() { "download.bin".to_string() } else { cleaned.to_string() }
}

#[tauri::command]
async fn download_file(app: tauri::AppHandle, url: String) -> Result<DownloadResult, String> {
    let parsed = url::Url::parse(&url).map_err(|e| e.to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("Разрешены только HTTP и HTTPS ссылки".into());
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .user_agent("ELYTRA Browser/0.3")
        .build().map_err(|e| e.to_string())?;
    let response = client.get(parsed.clone()).send().await.map_err(|e| e.to_string())?;
    if !response.status().is_success() { return Err(format!("HTTP {}", response.status())); }
    const MAX_BYTES: u64 = 512 * 1024 * 1024;
    if response.content_length().is_some_and(|n| n > MAX_BYTES) {
        return Err("Файл больше допустимого лимита ELYTRA (512 МБ)".into());
    }
    let header_name = response.headers().get(reqwest::header::CONTENT_DISPOSITION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split(';').map(str::trim).find_map(|part| {
            let value = part.strip_prefix("filename*=UTF-8''")
                .or_else(|| part.strip_prefix("filename="))?;
            Some(value.trim_matches('"').to_string())
        }));
    let path_name = parsed.path_segments().and_then(|mut s| s.next_back())
        .filter(|s| !s.is_empty()).unwrap_or("download.bin");
    let filename = safe_filename(header_name.as_deref().unwrap_or(path_name));
    let bytes = response.bytes().await.map_err(|e| e.to_string())?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err("Файл больше допустимого лимита ELYTRA (512 МБ)".into());
    }
    let mut dir: PathBuf = app.path().app_data_dir().map_err(|e| e.to_string())?;
    dir.push("downloads");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut path = dir.join(&filename);
    if path.exists() {
        let stem = std::path::Path::new(&filename).file_stem().and_then(|s| s.to_str()).unwrap_or("download");
        let ext = std::path::Path::new(&filename).extension().and_then(|s| s.to_str()).unwrap_or("");
        let mut n = 1;
        loop {
            let candidate = dir.join(if ext.is_empty() { format!("{stem} ({n})") } else { format!("{stem} ({n}).{ext}") });
            if !candidate.exists() { path = candidate; break; }
            n += 1;
        }
    }
    let final_name = path.file_name().and_then(|s| s.to_str()).unwrap_or(&filename).to_string();
    fs::write(&path, &bytes).map_err(|e| e.to_string())?;
    Ok(DownloadResult { path: path.to_string_lossy().to_string(), filename: final_name, bytes: bytes.len() })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![download_file])
        .run(tauri::generate_context!())
        .expect("error while running ELYTRA");
}
