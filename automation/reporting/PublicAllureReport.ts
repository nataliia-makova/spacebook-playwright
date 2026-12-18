import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Status, type StatusDetails, type TestResult } from 'allure-js-commons';
import { normalizeAllureLabels } from './allureLabels.js';

const publicLabels = new Set([
  'severity', 'language', 'framework', 'package', 'parentSuite', 'suite', 'subSuite', 'tag'
]);

function publicStatusDetails(status: TestResult['status']): StatusDetails {
  return status === Status.FAILED || status === Status.BROKEN
    ? { message: 'Detailed diagnostics are available in the workflow artifacts.' }
    : {};
}

// Copy only presentation metadata. Errors, nested HTTP/Playwright steps, attachments,
// parameters, links, fixture containers, and environment/history files stay in artifacts.
export function toPublicResult(result: TestResult): TestResult {
  return {
    uuid: result.uuid,
    name: result.name,
    fullName: result.fullName,
    historyId: result.historyId,
    testCaseId: result.testCaseId,
    status: result.status,
    stage: result.stage,
    start: result.start,
    stop: result.stop,
    statusDetails: publicStatusDetails(result.status),
    labels: normalizeAllureLabels(result.labels)
      .filter(label => publicLabels.has(label.name))
      .map(({ name, value }) => ({ name, value })),
    // Spec bodies contain only business-flow calls, so their top-level step names
    // describe the scenario. Technical steps beneath them can contain private URLs.
    steps: result.steps.map(step => ({
      name: step.name,
      status: step.status,
      stage: step.stage,
      start: step.start,
      stop: step.stop,
      statusDetails: publicStatusDetails(step.status),
      steps: [],
      attachments: [],
      parameters: []
    })),
    attachments: [],
    parameters: [],
    links: []
  };
}

export async function preparePublicResults(
  source = 'automation/allure-results',
  destination = 'automation/allure-public-results'
): Promise<number> {
  if (resolve(source) === resolve(destination)) {
    throw new Error('Public Allure results must use a separate directory.');
  }
  const entries = await readdir(source, { withFileTypes: true });
  const files = entries.filter(entry => entry.isFile() && entry.name.endsWith('-result.json'));
  if (files.length === 0) throw new Error('No Allure test results are available to publish.');

  const results = await Promise.all(files.map(async file => {
    const result = JSON.parse(await readFile(join(source, file.name), 'utf8')) as TestResult;
    return { name: file.name, result: toPublicResult(result) };
  }));

  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await Promise.all(results.map(({ name, result }) =>
    writeFile(join(destination, name), JSON.stringify(result))
  ));
  return results.length;
}
