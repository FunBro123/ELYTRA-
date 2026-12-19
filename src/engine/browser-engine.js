import { Webview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";

/**
 * Browser engine boundary.
 * The current production adapter is the operating-system WebView supplied by Tauri 2.
 * A Chromium/CEF adapter must implement this contract before it can replace this adapter.
 */
export const browserEngine = Object.freeze({
  id: "tauri-system-webview",
  kind: "system-webview",
  chromiumEmbedded: false,
  platforms: Object.freeze(["android", "windows", "linux", "macos"]),
});

export async function createBrowserView({ label, url, bounds }) {
  if (!label || typeof label !== "string") throw new TypeError("ELYTRA browser view requires a stable label");
  if (!url || typeof url !== "string") throw new TypeError("ELYTRA browser view requires a URL");
  if (!bounds || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) {
    throw new TypeError("ELYTRA browser view requires valid bounds");
  }
  return new Webview(getCurrentWindow(), label, { url, ...bounds, focus: true });
}
