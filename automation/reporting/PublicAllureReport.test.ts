import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Stage, Status, type TestResult } from 'allure-js-commons';
import { preparePublicResults, toPublicResult } from './PublicAllureReport.js';
import { normalizeAllureLabels } from './allureLabels.js';

const privateData = 'private-cookie-and-confirmation-token';

function rawResult(): TestResult {
  return {
    uuid: 'result-id', name: 'API-01: simultaneous bookings',
    fullName: 'api/bookings.spec.ts: API-01', historyId: 'history-id',
    testCaseId: 'test-case-id', status: Status.FAILED, stage: Stage.FINISHED,
    start: 1000, stop: 2000,
    statusDetails: { message: privateData, trace: privateData },
    description: privateData, descriptionHtml: privateData,
    precondition: privateData, expectedResult: privateData,
    labels: [
      { name: 'severity', value: 'critical' },
      { name: 'tag', value: 'allure.label.severity:critical' },
      { name: 'tag', value: 'pr' },
      { name: 'parentSuite', value: 'api' },
      { name: 'host', value: privateData },
      { name: 'unknown-future-label', value: privateData }
    ],
    parameters: [{ name: 'cookie', value: privateData }],
    attachments: [{ name: 'trace', source: privateData, type: 'application/zip' }],
    links: [{ name: 'confirmation', url: privateData }],
    steps: [{
      name: 'Submit two simultaneous bookings for the same slot',
      status: Status.FAILED, stage: Stage.FINISHED, start: 1100, stop: 1900,
      statusDetails: { message: privateData, trace: privateData },
      description: privateData,
      parameters: [{ name: 'payload', value: privateData }],
      attachments: [{ name: 'response', source: privateData, type: 'text/plain' }],
      steps: [{
        name: `POST /bookings/${privateData}`, status: Status.BROKEN,
        stage: Stage.FINISHED, statusDetails: {}, steps: [], attachments: [], parameters: []
      }]
    }]
  };
}

test('public report retains results, severity and business steps without private diagnostics', () => {
  const original = rawResult();
  const snapshot = JSON.stringify(original);
  const publicResult = toPublicResult(original);
  assert.equal(JSON.stringify(publicResult).includes(privateData), false);
  assert.equal(publicResult.status, Status.FAILED);
  assert.equal(publicResult.stop! - publicResult.start!, 1000);
  assert.equal(publicResult.historyId, 'history-id');
  assert.deepEqual(publicResult.labels, [
    { name: 'severity', value: 'critical' }, { name: 'tag', value: 'pr' },
    { name: 'parentSuite', value: 'api' }
  ]);
  assert.equal(publicResult.steps[0]?.name, original.steps[0]?.name);
  assert.equal(publicResult.steps[0]?.status, Status.FAILED);
  assert.equal(JSON.stringify(original), snapshot);
});

test('metadata tags already represented by labels cannot produce duplicate severity', () => {
  const labels = [
    { name: 'severity', value: 'critical' },
    { name: 'tag', value: 'allure.label.severity:critical' },
    { name: 'tag', value: '@allure.label.severity=critical' },
    { name: 'tag', value: 'pr' },
    { name: 'tag', value: 'security' }
  ];
  const original = structuredClone(labels);
  assert.deepEqual(normalizeAllureLabels(labels), [
    { name: 'severity', value: 'critical' },
    { name: 'tag', value: 'pr' },
    { name: 'tag', value: 'security' }
  ]);
  assert.deepEqual(labels, original);
});

test('a metadata tag without a matching explicit label retains its meaning', () => {
  const labels = [{ name: 'tag', value: 'allure.label.severity:blocker' }];
  assert.deepEqual(normalizeAllureLabels(labels), labels);
});

test('publication copies only sanitized result files and removes stale destination files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'spacebook-public-report-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'raw');
  const destination = join(root, 'public');
  await mkdir(source);
  await mkdir(destination);
  await writeFile(join(source, 'sample-result.json'), JSON.stringify(rawResult()));
  for (const name of ['sample-container.json', 'trace.zip', 'environment.properties']) {
    await writeFile(join(source, name), privateData);
  }
  await writeFile(join(destination, 'stale-attachment.txt'), privateData);
  assert.equal(await preparePublicResults(source, destination), 1);
  assert.deepEqual(await readdir(destination), ['sample-result.json']);
  assert.equal((await readFile(join(destination, 'sample-result.json'), 'utf8')).includes(privateData), false);
  assert.equal(await readFile(join(source, 'trace.zip'), 'utf8'), privateData);
});

test('publication rejects empty results and refuses to overwrite the raw results', async t => {
  const root = await mkdtemp(join(tmpdir(), 'spacebook-empty-report-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await assert.rejects(preparePublicResults(root, root), /separate directory/);
  await assert.rejects(preparePublicResults(root, join(root, 'public')), /No Allure test results/);
});
