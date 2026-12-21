import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveDatabasePath } from '../config.js';

test('the default database is inside the application directory', () => {
  assert.equal(resolveDatabasePath(), path.resolve('app/data/spacebook.sqlite'));
});

test('existing root environment files still select the moved local database', () => {
  for (const legacy of ['./data/spacebook.sqlite', path.resolve('data/spacebook.sqlite')]) {
    assert.equal(resolveDatabasePath(legacy), path.resolve('app/data/spacebook.sqlite'));
  }
});

test('explicit custom database paths are preserved without redirection', () => {
  for (const custom of ['./app/data/custom.sqlite', './data/custom.sqlite', '/private/tmp/spacebook-config-test.sqlite']) {
    assert.equal(resolveDatabasePath(custom), path.resolve(custom));
  }
});
