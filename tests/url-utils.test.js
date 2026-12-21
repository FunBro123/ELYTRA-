import test from "node:test";
import assert from "node:assert/strict";
import { isWebUrl, normalizeAddress } from "../src/engine/url-utils.js";

test("normalizes explicit HTTP and HTTPS URLs", () => {
  assert.equal(normalizeAddress("https://example.com/a"), "https://example.com/a");
  assert.equal(normalizeAddress("http://example.com"), "http://example.com/");
});

test("adds HTTPS to domain-like input", () => {
  assert.equal(normalizeAddress("example.com/path"), "https://example.com/path");
});

test("turns ordinary text into a search", () => {
  assert.equal(normalizeAddress("cats and dogs"), "https://www.google.com/search?q=cats%20and%20dogs");
});

test("rejects dangerous and unsupported schemes", () => {
  assert.equal(normalizeAddress("javascript:alert(1)"), null);
  assert.equal(normalizeAddress("file:///etc/passwd"), null);
  assert.equal(normalizeAddress("data:text/html,hello"), null);
});

test("rejects unsafe custom search engines", () => {
  assert.equal(normalizeAddress("test", "javascript:alert(1)"), "https://www.google.com/search?q=test");
});

test("recognizes only HTTP and HTTPS URLs", () => {
  assert.equal(isWebUrl("https://example.com"), true);
  assert.equal(isWebUrl("file:///tmp/x"), false);
});
