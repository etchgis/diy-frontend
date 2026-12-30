import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readableTextColor } from '../../../modules/transit-destinations/contrast.ts';

test('keeps a readable slide color even when another color has more contrast', () => {
  assert.equal(readableTextColor('#fff', '#767676'), '#767676');
});

test('replaces text just below 4.5 to 1 and white on the light blue row', () => {
  assert.equal(readableTextColor('#fff', '#777777'), '#192F51');
  assert.equal(readableTextColor('#78B1DD', '#ffffff'), '#192F51');
});

test('uses white on a dark legend and the stronger fallback on gray', () => {
  assert.equal(readableTextColor('#192F51', '#000'), '#ffffff');
  assert.equal(readableTextColor('#888', '#888'), '#192F51');
});

test('keeps the chosen color when a color is not a hex value', () => {
  assert.equal(readableTextColor('white', 'black'), 'black');
  assert.equal(readableTextColor('rgb(255,255,255)', '#000000'), '#000000');
  assert.equal(readableTextColor('ffffff', '#ffffff'), '#ffffff');
  assert.equal(readableTextColor('#ffffff', 'black'), 'black');
});
