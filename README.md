# ELYTRA

Cross-platform browser project built with Rust, Tauri 2, JavaScript and HTML/CSS.

## Platforms
- Android
- Windows
- Linux
- macOS

## Implemented application features
- Multi-tab browsing with back, forward, reload, tab close and private tabs.
- Session restore for regular tabs.
- Recently closed tab recovery and duplicate-tab shortcut.
- Address bar with selectable Google, Bing and DuckDuckGo search.
- Bookmarks and browsing history with search filters.
- Per-site notes.
- Reader mode for extracting the visible page's text into a simplified reading view.
- Page zoom and find-in-page shortcuts.
- Download manager for direct HTTP/HTTPS file URLs, with safe filenames, timeout and a 512 MB size limit.
- Browser data backup and restore for bookmarks, history, notes, extensions, downloads, theme and closed-tab list.
- Theme catalogue, local theme customization and theme import.
- User JavaScript extensions with domain matching, enable/disable, edit, import and export.
- Basic cosmetic ad filtering for common ad elements.
- Page translation via an external Google Translate page.
- Print-to-PDF and best-effort full-page PNG capture.

## Important limitations
ELYTRA now isolates page creation behind a browser-engine adapter (`src/engine/browser-engine.js`). The active adapter is still Tauri 2 system WebView; this boundary is groundwork for a real Chromium adapter, not a bundled Chromium engine. ELYTRA uses the operating-system WebView: Android System WebView, WebView2 on Windows, WebKitGTK on Linux and WKWebView on macOS. It does not bundle an independent Chromium or Gecko engine.

The phishing feed is a community-maintained signal for known phishing domains, not a complete Safe Browsing service: it can miss new threats and may occasionally flag a legitimate domain. The feed is refreshed at startup when older than six hours and can also be refreshed manually. The cosmetic ad filter removes selected DOM elements; it is not a full network-level tracker blocker. Direct-link download interception does not cover every JavaScript, Blob, POST or streaming download flow. Native direct-URL downloads are streamed in chunks to a temporary file and moved into the downloads folder only after completion. The translation feature opens an external service. The PNG capture can miss cross-origin images or fail when the remote capture library is unavailable. The extension system runs user-provided JavaScript and is not compatible with the Chrome Web Store extension API. Private tabs are a UI/session feature and should not be treated as a guarantee of forensic-grade privacy or complete cookie isolation.

## Development
Install Node.js 22, Rust stable and the platform prerequisites. Run `npm install`, then `npm run tauri dev`.

For Android, initialize the Tauri Android project with `cargo tauri android init`, then build with `cargo tauri android build --apk`.
