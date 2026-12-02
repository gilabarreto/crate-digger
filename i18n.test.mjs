// Every English string sent to t() or marked data-t needs a Portuguese entry in PT.
// Run: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const PT = JSON.parse(html.match(/const PT = (\{.*?\});\n/s)[1]);
const norm = s => s.replace(/\s+/g, ' ').trim();

test('t() keys have a Portuguese entry', () => {
  const keys = [...html.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map(m => m[1].replace(/\\n/g, '\n').replace(/\\(.)/g, '$1'));
  assert.ok(keys.length > 50);
  assert.deepEqual(keys.filter(k => !(k in PT)), []);
});

test('data-t elements have a Portuguese entry', () => {
  const keys = [...html.matchAll(/<(\w+)[^>]*\sdata-t[\s>][^>]*?>?([\s\S]*?)<\/\1>/g)].map(m => norm(m[2]));
  assert.ok(keys.length > 15);
  assert.deepEqual(keys.filter(k => !(k in PT)), []);
});

test('nothing named t hides the t() function', () => {
  // A callback named t once emptied the track list. Only function t(s, vars) may bind t.
  const js = html.split('<script>\n')[1];
  const bindings = [...js.matchAll(/(?:[(,]\s*t\s*[,)=]|\bt\s*=>|(?:const|let|var)\s+t\b)/g)].map(m => m[0]);
  assert.deepEqual(bindings.filter(b => b !== '(s, vars = {}) {' ), []);
});

test('Worker error messages have a Portuguese entry', () => {
  const worker = readFileSync(new URL('./api/worker.js', import.meta.url), 'utf8');
  const keys = [...worker.matchAll(/error: '([^']+)'/g)].map(m => m[1]).filter(k => !/^(Not found|Spotify |YouTube: )/.test(k));
  assert.deepEqual(keys.filter(k => !(k in PT)), []);
});
