import assert from "node:assert/strict";
import test from "node:test";
import { desktopPlatform } from "./desktop-downloads.mjs";

test("matches desktop platforms using current and legacy browser data", () => {
  assert.equal(desktopPlatform({ userAgentData: { platform: "Windows" }, platform: "MacIntel" }), "windows");
  assert.equal(desktopPlatform({ platform: "Win32" }), "windows");
  assert.equal(desktopPlatform({ userAgentData: { platform: "macOS" } }), "mac");
  assert.equal(desktopPlatform({ platform: "MacIntel" }), "mac");
  assert.equal(desktopPlatform({ platform: "Linux x86_64" }), "linux");
});

test("keeps the platform picker for mobile and unknown platforms", () => {
  assert.equal(desktopPlatform({ userAgentData: { platform: "Android", mobile: true }, platform: "Linux armv8l" }), undefined);
  assert.equal(desktopPlatform({ platform: "MacIntel", maxTouchPoints: 5 }), undefined);
  assert.equal(desktopPlatform({ platform: "iPhone" }), undefined);
  assert.equal(desktopPlatform({ platform: "Linux x86_64", userAgent: "Mozilla/5.0 (Linux; Android 14)" }), undefined);
  assert.equal(desktopPlatform({ platform: "Linux x86_64", userAgent: "Mozilla/5.0 (X11; CrOS x86_64)" }), undefined);
  assert.equal(desktopPlatform({ platform: "Linux aarch64" }), undefined);
  assert.equal(desktopPlatform({ userAgentData: { platform: "Chrome OS" } }), undefined);
});
