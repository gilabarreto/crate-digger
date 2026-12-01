// parseSetlist reads "Artist - Title" lines out of YouTube descriptions and comments.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const parseSetlist = new Function(html.match(/function parseSetlist[\s\S]*?\n}\n/)[0] + 'return parseSetlist;')();

test('reads timestamps, numbering and both orders', () => {
  const text = '00:00 Black Sheep - Without A Doubt\n2. Nonchalant – Until The Day 4:31\nhttps://x.y/z - link';
  assert.deepEqual(parseSetlist(text, true), [
    { artist: 'Black Sheep', title: 'Without A Doubt' },
    { artist: 'Nonchalant', title: 'Until The Day' },
  ]);
  assert.deepEqual(parseSetlist('Payback - James Brown', false), [{ title: 'Payback', artist: 'James Brown' }]);
});

test('skips divider lines', () => {
  assert.deepEqual(parseSetlist('———————————————\n—— ——\n-- --', true), []);
});
