import assert from 'node:assert/strict';
import test from 'node:test';
import { hasLiveMtaTime } from '../../../utils/mtaServices.ts';

const subway = '4ba6280d-346d-4584-a4d1-ed3a1e80b4d3';
const nice = '57a66b26-382a-4363-b8f2-8057200882e3';

test('only a live row of the MTA counts as a live MTA time', () => {
  assert.equal(hasLiveMtaTime([]), false);
  assert.equal(hasLiveMtaTime([{ isRealtime: false, _sourceService: subway }]), false);
  assert.equal(hasLiveMtaTime([{ isRealtime: true, _sourceService: nice }, { isRealtime: false, _sourceService: subway }]), false);
  assert.equal(hasLiveMtaTime([{ isRealtime: true }]), false);
  assert.equal(hasLiveMtaTime([{ isRealtime: true, _sourceService: nice }, { isRealtime: true, _sourceService: subway }]), true);
});
