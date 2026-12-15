import jsQR from "jsqr";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// Use qrcode.react's bundled qrcodegen via ReactDOMServer or direct matrix check
// Actually we can verify parseHandoverToken + jsQR directly!
const TOKEN_REGEX = /[a-f0-9]{32}/i;

function parseHandoverToken(raw) {
  const match = raw.trim().match(TOKEN_REGEX);
  return match ? match[0].toLowerCase() : null;
}

// Test parser across all expected QR payload formats
const sample = "ee55ff66778899001122334455667788";
assert.equal(parseHandoverToken(sample), sample);
assert.equal(parseHandoverToken(sample.toUpperCase()), sample);
assert.equal(parseHandoverToken(`https://honeychain.local/t/${sample}`), sample);
assert.equal(
  parseHandoverToken(`http://127.0.0.1:3000/transfers?token=${sample}`),
  sample
);
assert.equal(parseHandoverToken("https://example.com/not-a-token"), null);
assert.equal(typeof jsQR, "function");

console.log("Token parser & jsQR availability checks passed!");
