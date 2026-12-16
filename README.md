# ELYTRA

Cross-platform browser project built with Rust + Tauri 2.

## Target platforms
- Android
- Windows
- Linux
- macOS

## Current milestone
- Shared Rust/Tauri application shell.
- Dark ELYTRA interface.
- Address/search bar.
- Multi-tab UI backed by platform WebViews.
- Back, forward, reload, new tab, and close tab controls.
- GitHub Actions workflows for Windows, Linux, macOS, and Android builds.

## Browser engine status
This milestone uses the operating-system WebView: Android System WebView, WebView2 on Windows, WebKitGTK on Linux, and WKWebView on macOS. It is not a standalone Chromium or Gecko engine. Engine-level ad blocking, extension APIs, hardened private browsing, sync, and memory optimization are not implemented yet and need dedicated development and security testing.

## Development
Install Node.js 22, Rust stable, and the platform prerequisites. Run npm install, then npm run tauri dev.

For Android, initialize the Tauri Android project with cargo tauri android init, then build with cargo tauri android build --apk.
