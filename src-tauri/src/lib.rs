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

    // Stream to a temporary file instead of buffering the whole download in RAM.
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default().as_nanos();
    let temp_path = dir.join(format!(".elytra-{stamp}.part"));
    let mut file = tokio::fs::File::create(&temp_path).await.map_err(|e| e.to_string())?;
    let mut stream = response.bytes_stream();
    let mut total: u64 = 0;
    use futures_util::StreamExt;
    use tokio::io::AsyncWriteExt;
    while let Some(chunk) = stream.next().await {
        let chunk = match chunk {
            Ok(chunk) => chunk,
            Err(error) => {
                drop(file);
                let _ = tokio::fs::remove_file(&temp_path).await;
                return Err(error.to_string());
            }
        };
        total = total.saturating_add(chunk.len() as u64);
        if total > MAX_BYTES {
            drop(file);
            let _ = tokio::fs::remove_file(&temp_path).await;
            return Err("Файл больше допустимого лимита ELYTRA (512 МБ)".into());
        }
        if let Err(error) = file.write_all(&chunk).await {
            drop(file);
            let _ = tokio::fs::remove_file(&temp_path).await;
            return Err(error.to_string());
        }
    }
    if let Err(error) = file.flush().await {
        drop(file);
        let _ = tokio::fs::remove_file(&temp_path).await;
        return Err(error.to_string());
    }
    drop(file);
    if let Err(error) = tokio::fs::rename(&temp_path, &path).await {
        let _ = tokio::fs::remove_file(&temp_path).await;
        return Err(error.to_string());
    }

    let final_name = path.file_name().and_then(|s| s.to_str()).unwrap_or(&filename).to_string();
    Ok(DownloadResult { path: path.to_string_lossy().to_string(), filename: final_name, bytes: total as usize })
}


#[tauri::command]
async fn save_download_blob(app: tauri::AppHandle, filename: String, data_base64: String) -> Result<DownloadResult, String> {
    use base64::Engine;
    const MAX_BLOB_BYTES: usize = 64 * 1024 * 1024;
    if data_base64.len() > (MAX_BLOB_BYTES * 4 / 3 + 8) {
        return Err("Blob превышает лимит ELYTRA (64 МБ)".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.as_bytes()).map_err(|_| "Некорректные данные Blob".to_string())?;
    if bytes.len() > MAX_BLOB_BYTES {
        return Err("Blob превышает лимит ELYTRA (64 МБ)".into());
    }
    let filename = safe_filename(&filename);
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
    tokio::fs::write(&path, &bytes).await.map_err(|e| e.to_string())?;
    let final_name = path.file_name().and_then(|s| s.to_str()).unwrap_or(&filename).to_string();
    Ok(DownloadResult { path: path.to_string_lossy().to_string(), filename: final_name, bytes: bytes.len() })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![download_file, save_download_blob])
        .run(tauri::generate_context!())
        .expect("error while running ELYTRA");
}


#[cfg(test)]
mod tests {
    use super::safe_filename;

    #[test]
    fn filename_rejects_path_separators_and_unsafe_characters() {
        assert_eq!(safe_filename("../../hello world?.zip"), "hello world.zip");
    }

    #[test]
    fn filename_has_fallback_when_empty() {
        assert_eq!(safe_filename("../../"), "download.bin");
        assert_eq!(safe_filename("..."), "download.bin");
    }

    #[test]
    fn filename_is_length_limited() {
        let input = format!("{}.txt", "a".repeat(200));
        assert!(safe_filename(&input).len() <= 120);
    }
}
