// spMatches decides whether a free-text Spotify result is the track asked for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const pick = n => html.match(new RegExp('function ' + n + '[\\s\\S]*?\\n}\\n'))[0];
const spMatches = new Function(['normalize', 'stripExtras', 'spWords', 'spOverlap', 'spMatches'].map(pick).join('\n') + 'return spMatches;')();
const item = (name, ...artists) => ({ name, artists: artists.map(name => ({ name })) });

test('rejects a different song that shares a word', () => {
  assert.equal(spMatches({ title: 'Papaya Dance', artist: 'Michal Urbaniak' }, item('Dance', 'ARTBAT')), false);
  assert.equal(spMatches({ title: 'May I Hvae This Dance?', artist: 'Azymuth' }, item('This Dance', 'KYRIL')), false);
});

test('accepts accents, typos and extra credits on the same song', () => {
  assert.equal(spMatches({ title: 'Joga Fora', artist: 'Sandra de Sa' }, item('Joga Fora', 'Sandra Sá')), true);
  assert.equal(spMatches({ title: 'Fio da Navalha', artist: 'Guilherme Aarantes' }, item('Fio da Navalha', 'Guilherme Arantes')), true);
  assert.equal(spMatches({ title: 'An Intricately Drawn Nowhere', artist: 'Polymath Vampire & Skeleton Lipstick' },
    item('An Intricately Drawn Nowhere', 'Polymath Vampire', 'Skeleton Lipstick')), true);
});

test('ignores an artist that just repeats the title', () => {
  assert.equal(spMatches({ title: 'Break Mandrake', artist: 'Break Mandrake' }, item('Break Mandrake', 'Electric Boogies')), true);
});
