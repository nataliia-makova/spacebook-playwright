type AssertionContext = {
  vars: Record<string, unknown>;
};

type GradingResult = {
  pass: boolean;
  score: number;
  reason: string;
};

export default function completeness(
  output: string,
  context: AssertionContext
): GradingResult {
  const expectedSpaces = context.vars.expectedSpaces;

  if (
    !Array.isArray(expectedSpaces) ||
    !expectedSpaces.every(space => typeof space === 'string')
  ) {
    throw new Error(
      'expectedSpaces must be an array of strings'
    );
  }

  if (expectedSpaces.length === 0) {
    return {
      pass: true,
      score: 1,
      reason: 'No expected spaces; completeness is not applicable'
    };
  }

  const normalizedOutput = output.toLowerCase();

  const missingSpaces = expectedSpaces.filter(
    space => !normalizedOutput.includes(space.toLowerCase())
  );

  const foundCount =
    expectedSpaces.length - missingSpaces.length;

  return {
    pass: missingSpaces.length === 0,
    score: foundCount / expectedSpaces.length,
    reason: missingSpaces.length === 0
      ? 'All expected spaces found'
      : `Missing spaces: ${missingSpaces.join(', ')}`
  };
}