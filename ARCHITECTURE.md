# ELYTRA browser engine architecture

## Goal

Keep the existing ELYTRA interface and product features while evolving the application into a maintainable, full browser shell for Android, Windows, Linux and macOS.

## Current implementation

The current application is a Tauri 2 shell. Web pages are opened in operating-system WebViews. This means the browser does not own the rendering engine, network stack, cookie implementation, process model or extension runtime. Features implemented in the ELYTRA UI cannot override those platform limitations.

## Engine strategy

### Desktop: Chromium Embedded Framework (CEF)

Use CEF as the embedded Chromium engine on Windows, Linux and macOS. CEF exposes browser callbacks for navigation, resource loading, context menus, printing and JavaScript integration, and uses Chromium's multi-process architecture. The desktop integration must package the CEF runtime, resources and subprocess correctly for each operating system.

### Android: Android System WebView / Chromium

Use Android's supported WebView integration, with AndroidX WebKit feature detection. The WebView provider is updated independently from ELYTRA, so exact engine versions can differ between devices. Do not promise identical Chromium versions across Android and desktop.

## Shared ELYTRA browser services

The engine-specific adapters must expose one shared interface to the existing UI:
- create, activate, close and restore tabs;
- navigate, reload, back and forward;
- observe navigation, title, loading progress and errors;
- manage per-profile cookies, cache and storage;
- handle downloads and download progress;
- intercept requests for privacy filters;
- expose find-in-page, zoom, printing and screenshots;
- expose permissions for camera, microphone, location, notifications and popups;
- provide a constrained extension API with explicit permissions.

Keep bookmarks, history, notes, themes, theme catalogue, reader mode, translation entry point, backup/restore and the existing ELYTRA UI. Migrate each feature to the shared browser-services interface rather than deleting it.

## Required milestones

1. **Engine abstraction:** remove direct Tauri Webview calls from UI code and define a typed BrowserEngine adapter contract. Keep the existing WebView adapter as the working implementation during migration.
2. **Desktop Chromium adapter:** integrate CEF on Windows, Linux and macOS; package helper processes and runtime resources; verify navigation, keyboard input, GPU fallback, audio/video, WebRTC, downloads and shutdown.
3. **Android adapter:** implement the native Android WebView bridge, AndroidX WebKit feature detection, safe browsing settings, download callbacks, permission prompts and lifecycle handling.
4. **Profiles and privacy:** separate regular and private profiles; ensure private tabs do not persist history, session state or site data after the private profile is closed.
5. **Network controls:** add request/response interception, filter-list updates, exceptions, per-site controls and clear user-visible status. Cosmetic DOM cleanup remains a fallback, not the main blocker.
6. **Downloads and permissions:** support progress, cancellation, resume where supported, destination selection, MIME handling and explicit permission prompts.
7. **Extensions:** design a permissioned ELYTRA extension API. Do not execute arbitrary imported scripts with unrestricted privileges. Chrome Web Store compatibility is a separate, large project and must not be claimed unless implemented and tested.
8. **Quality and release:** automated engine tests, security checks, crash recovery, accessibility, update strategy, licensing notices and per-platform release validation.

## Non-negotiable compatibility rules

- Preserve the existing ELYTRA features and data formats; add migrations when schemas change.
- Never silently replace the working browser engine before the new adapter passes platform tests.
- Do not advertise Chrome-equivalent extension compatibility, network filtering, private browsing or download interception until verified.
- Keep Android, Windows, Linux and macOS as release targets. Document platform-specific differences honestly.

## Why this is a staged migration

CEF is a native C/C++ Chromium embedding framework with multiple processes and platform-specific packaging. It is not a drop-in Tauri WebView replacement and its documented build targets are desktop platforms. Android uses its own supported WebView integration and feature-detection APIs. Therefore a true cross-platform implementation requires two engine adapters behind one shared ELYTRA browser-services interface, plus substantial native code and testing.
