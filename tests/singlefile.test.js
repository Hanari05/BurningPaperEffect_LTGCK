import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSingleFile } from '../scripts/verify-singlefile.mjs';

const document = additions => `<!doctype html><html><head>
<meta http-equiv="Content-Security-Policy" content="connect-src 'none'">
<script type="application/json" id="third-party-licenses">{}</script>
<style>canvas { display:block; }</style></head><body><canvas></canvas>
<script type="module">console.log('self-contained');</script>${additions}</body></html>`;

test('chấp nhận HTML nhúng và ảnh data URL', () => {
  assert.deepEqual(inspectSingleFile(document('<img src="data:image/png;base64,AAAA">')), []);
  assert.deepEqual(inspectSingleFile(document('').replaceAll("'none'", '&#39;none&#39;')), []);
});
test('phát hiện script, CSS, ảnh và poster ngoài HTML', () => {
  for (const tag of ['<script src="./app.js"></script>', '<link rel="stylesheet" href="/style.css">',
    '<img src="https://example.com/paper.png">', '<style>x{background:url(./paper.png)}</style>',
    '<video poster="./frame.png"></video>']) {
    assert.ok(inspectSingleFile(document(tag)).length > 0, tag);
  }
});
test('phát hiện import động/tĩnh chưa được gộp', () => {
  assert.ok(inspectSingleFile(document('<script type="module">import("./chunk.js")</script>')).length);
  assert.ok(inspectSingleFile(document('<script type="module">import "./chunk.js";</script>')).length);
});
