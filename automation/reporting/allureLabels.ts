import type { Label } from 'allure-js-commons';

// Playwright exposes title metadata as tags as well as Allure labels. Allure 3
// converts these tags back into labels, duplicating values already parsed by the reporter.
export function normalizeAllureLabels(labels: readonly Label[]): Label[] {
  return labels.filter(label => {
    if (label.name !== 'tag') return true;
    const metadata = /^@?allure\.label\.([^:=]+)[:=](.+)$/.exec(label.value);
    if (!metadata) return true;
    return !labels.some(existing =>
      existing.name === metadata[1] && existing.value === metadata[2]
    );
  });
}
