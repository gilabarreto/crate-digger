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

const pick = n => html.match(new RegExp('function ' + n + '[\\s\\S]*?\\n}\\n'))[0];
const setlistLooksSwapped = new Function(['normalize', 'stripExtras', 'setlistLooksSwapped'].map(pick).join('\n') + 'return setlistLooksSwapped;')();

test('detects a setlist read in the wrong order against YouTube music', () => {
  const music = [{ title: 'Summer Breeze', artist: 'Piper' }, { title: 'Joga Fora', artist: 'Sandra De Sá' }];
  const swapped = [{ artist: 'Summer Breeze', title: 'Piper' }, { artist: 'Joga Fora', title: 'Sandra de Sa' }, { artist: 'Manuel', title: 'Ed Motta' }];
  assert.equal(setlistLooksSwapped(swapped, music), true);
  assert.equal(setlistLooksSwapped(swapped.map(x => ({ title: x.artist, artist: x.title })), music), false);
});

test('strips numbering before a timestamp and numbers with a colon', () => {
  assert.deepEqual(parseSetlist('1.\t0:16 - No Bom Sentido - Robson Jorge & Lincoln Olivetti\n12. 1:02:30 - Dia D - Marcos Valle', false), [
    { title: 'No Bom Sentido', artist: 'Robson Jorge & Lincoln Olivetti' },
    { title: 'Dia D', artist: 'Marcos Valle' },
  ]);
  assert.deepEqual(parseSetlist('1: No Diggity - Blackstreet\n#2 Shine - Modea', false), [
    { title: 'No Diggity', artist: 'Blackstreet' },
    { title: 'Shine', artist: 'Modea' },
  ]);
});
