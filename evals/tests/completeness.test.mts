import { test } from 'node:test';
import assert from 'node:assert/strict';
import completeness from '../assertions/completeness.mjs';

const expectedSpaces = [
  'Daylight Studio',
  'Roundtable Podcast Studio',
  'The Rehearsal Room'
];

const context = {
  vars: { expectedSpaces }
};

test('passes when all expected spaces are present', () => {
  const result = completeness(
    expectedSpaces.join(', '),
    context
  );

  assert.equal(result.pass, true);
  assert.equal(result.score, 1);
});

test('fails with partial score when a space is missing', () => {
  const result = completeness(
    'Daylight Studio and Roundtable Podcast Studio',
    context
  );

  assert.equal(result.pass, false);
  assert.equal(result.score, 2 / 3);
  assert.equal(
    result.reason,
    'Missing spaces: The Rehearsal Room'
  );
});

test('returns zero when no expected spaces are present', () => {
  const result = completeness(
    'No matching spaces found',
    context
  );

  assert.equal(result.pass, false);
  assert.equal(result.score, 0);
});

test('matches space names case-insensitively', () => {
  const result = completeness(
    expectedSpaces.join(', ').toUpperCase(),
    context
  );

  assert.equal(result.pass, true);
  assert.equal(result.score, 1);
});

test('passes when no expected spaces are provided', () => {
  const result = completeness('Some response', {
    vars: { expectedSpaces: [] }
  });

  assert.deepEqual(result, {
    pass: true,
    score: 1,
    reason: 'No expected spaces; completeness is not applicable'
  });
});

test('rejects invalid expected spaces data', () => {
  assert.throws(() =>
    completeness('Some response', {
      vars: { expectedSpaces: 'Invalid data' }
    })
  );
});