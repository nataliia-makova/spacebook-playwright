import { test } from 'node:test';
import assert from 'node:assert/strict';
import factualCorrectness from '../assertions/factualCorrectness.mjs';

test('passes when the actual answer matches the expected fact', () => {
  const result = factualCorrectness('€90', {
    vars: { expectedAnswers: ['€90'] }
  });

  assert.deepEqual(result, {
    pass: true,
    score: 1,
    reason: 'Answer matches an expected fact'
  });
});

test('matches expected answers without regard to letter case', () => {
  const result = factualCorrectness('90 eur', {
    vars: { expectedAnswers: ['90 EUR'] }
  });

  assert.equal(result.pass, true);
  assert.equal(result.score, 1);
});

test('fails when the actual amount is greater than expected', () => {
  const result = factualCorrectness('€190', {
    vars: { expectedAnswers: ['€90'] }
  });

  assert.equal(result.pass, false);
  assert.equal(result.score, 0);
});

test('fails when the actual amount is less than expected', () => {
  const result = factualCorrectness('€30', {
    vars: { expectedAnswers: ['€90'] }
  });

  assert.equal(result.pass, false);
  assert.equal(result.score, 0);
});

test('fails when an expected amount appears in a negated sentence', () => {
  const result = factualCorrectness('It does not cost €90.', {
    vars: { expectedAnswers: ['€90'] }
  });

  assert.equal(result.pass, false);
  assert.equal(result.score, 0);
});

test('fails when the actual answer is empty', () => {
  const result = factualCorrectness('', {
    vars: { expectedAnswers: ['€90'] }
  });

  assert.equal(result.pass, false);
  assert.equal(result.score, 0);
});

test('rejects missing expected answers', () => {
  assert.throws(
    () => factualCorrectness('€90', { vars: {} }),
    /expectedAnswers must be a non-empty array of strings/
  );

  assert.throws(
    () => factualCorrectness('€90', { vars: { expectedAnswers: [] } }),
    /expectedAnswers must be a non-empty array of strings/
  );
});
