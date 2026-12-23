type AssertionContext = {
  vars: Record<string, unknown>;
};

type GradingResult = {
  pass: boolean;
  score: number;
  reason: string;
};

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!]$/, '');
}

export default function factualCorrectness(
  output: string,
  context: AssertionContext
): GradingResult {
  const { expectedAnswers } = context.vars;

  if (
    !Array.isArray(expectedAnswers) ||
    expectedAnswers.length === 0 ||
    !expectedAnswers.every(
      answer => typeof answer === 'string'
    )
  ) {
    throw new Error(
      'expectedAnswers must be a non-empty array of strings'
    );
  }

  const normalizedOutput = normalize(output);

  const pass = expectedAnswers.some(
    answer => normalize(answer) === normalizedOutput
  );

  return {
    pass,
    score: pass ? 1 : 0,
    reason: pass
      ? 'Answer matches an expected fact'
      : `Expected one of: ${expectedAnswers.join(', ')}. Actual: ${output}`
  };
}