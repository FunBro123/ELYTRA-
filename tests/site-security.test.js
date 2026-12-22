import test from "node:test";
import assert from "node:assert/strict";
import { classifyNavigation, normalizeDomainRules } from "../src/engine/site-security.js";

test("allows normal web pages", () => {
  assert.equal(classifyNavigation("https://example.com").action, "allow");
});

test("blocks code and local-file schemes", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,hi", "file:///etc/passwd", "vbscript:msgbox(1)", "blob:https://example.com/id"]) {
    assert.equal(classifyNavigation(url).action, "block", url);
  }
});

test("asks before external application protocols", () => {
  for (const url of ["mailto:test@example.com", "tel:+123456", "sms:+123456", "geo:52.3,4.9", "intent://scan/#Intent;scheme=zxing;end"]) {
    assert.equal(classifyNavigation(url).action, "confirm-external", url);
  }
});

test("allows NEX schemes and configured NEX domains", () => {
  assert.equal(classifyNavigation("nexchat://open").trusted, "nex");
  assert.equal(classifyNavigation("https://chat.example.com", { nexDomains: ["example.com"] }).trusted, "nex");
  assert.equal(classifyNavigation("https://service.nex").trusted, "nex");
});

test("blocks domains explicitly added to the block list", () => {
  assert.equal(classifyNavigation("https://bad.example/path", { blockedDomains: ["example"] }).action, "block");
  assert.equal(classifyNavigation("https://good.test", { blockedDomains: ["example"] }).action, "allow");
});

test("normalizes domain rules", () => {
  assert.deepEqual(normalizeDomainRules([" Example.COM ", "*.example.com", "", "bad/path", "example.com"]), ["example.com"]);
});


test("blocks domains found in the threat intelligence feed", () => {
  assert.equal(classifyNavigation("https://login.bad.example", { threatDomains: ["bad.example"] }).action, "block");
  assert.equal(classifyNavigation("https://good.example", { threatDomains: ["bad.example"] }).action, "allow");
});

test("NEX trust requires an explicit configured domain, not an arbitrary .nex suffix", () => {
  assert.equal(classifyNavigation("https://unknown.nex").action, "allow");
  assert.equal(classifyNavigation("https://unknown.nex").trusted, false);
  assert.equal(classifyNavigation("https://chat.example.com", { nexDomains: ["example.com"] }).trusted, "nex");
});


import { parseThreatFeed } from "../src/engine/threat-feed.js";

test("parses clean phishing domains and hosts entries from the community feed", () => {
  assert.deepEqual(parseThreatFeed("# comment\nexample-phish.test\n0.0.0.0 evil.example.test\n127.0.0.1 localhost\nhttps://bad.example.test/path\ninvalid_domain\n"), ["example-phish.test", "evil.example.test", "bad.example.test"]);
});

test("deduplicates and normalizes threat feed domains", () => {
  assert.deepEqual(parseThreatFeed("Example.com\nexample.com\n*.sub.example.com\n"), ["example.com", "sub.example.com"]);
});
