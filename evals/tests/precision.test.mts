import { test } from 'node:test';
import assert from 'node:assert/strict';
import precision from '../assertions/precision.mjs';

test('passes when expected spaces are empty and no catalogue space is found', () => {
  const context = {
    vars: {
      expectedSpaces: [],
      catalogueSpaces: ['Studio A']
    }
  };

  assert.deepEqual(precision('No matching spaces', context), {
    pass: true,
    score: 1,
    reason: 'No unexpected catalogue spaces found'
  });
});

test('fails when an unexpected catalogue space is found with empty expectations', () => {
  const context = {
    vars: {
      expectedSpaces: [],
      catalogueSpaces: ['Studio A']
    }
  };

  assert.deepEqual(precision('Studio A', context), {
    pass: false,
    score: 0,
    reason: 'Unexpected spaces: Studio A'
  });
});

test('rejects invalid expected dataset values', () => {
  assert.throws(() =>
    precision('Studio A', {
      vars: {
        expectedSpaces: 'Invalid data',
        catalogueSpaces: ['Studio A']
      }
    })
  );
});

test('passes when expected recommendation spaces are present', () => {
  const result = precision('Studio A', {
    vars: {
      expectedSpaces: ['Studio A'],
      catalogueSpaces: ['Studio A', 'Studio B']
    }
  });

  assert.deepEqual(result, {
    pass: true,
    score: 1,
    reason: 'No unexpected catalogue spaces found'
  });
});
