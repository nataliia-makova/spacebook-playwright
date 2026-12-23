type AssertionContext = {
  vars: Record<string, unknown>;
};

type GradingResult = {
  pass: boolean;
  score: number;
  reason: string;
};

export default function precision(
  output: string,
  context: AssertionContext
): GradingResult {
  const { expectedSpaces, catalogueSpaces } = context.vars;

  if (
    !Array.isArray(expectedSpaces) ||
    !Array.isArray(catalogueSpaces)
  ) {
    throw new Error(
      'Expected spaces and catalogue spaces must be arrays'
    );
  }

  const normalizedOutput = output.toLowerCase();

  const foundSpaces = catalogueSpaces.filter(
    space => normalizedOutput.includes(space.toLowerCase())
  );

  if (expectedSpaces.length === 0) {
    const pass = foundSpaces.length === 0;

    return {
      pass,
      score: pass ? 1 : 0,
      reason: pass
        ? 'No unexpected catalogue spaces found'
        : `Unexpected spaces: ${foundSpaces.join(', ')}`
    };
  }

  const incorrectSpaces = foundSpaces.filter(
    space => !expectedSpaces.includes(space)
  );

  const correctCount =
    foundSpaces.length - incorrectSpaces.length;

  return {
    pass: foundSpaces.length > 0 &&
          incorrectSpaces.length === 0,

    score: foundSpaces.length > 0
      ? correctCount / foundSpaces.length
      : 0,

    reason: foundSpaces.length === 0
      ? 'No catalogue spaces found'
      : incorrectSpaces.length === 0
        ? 'No unexpected catalogue spaces found'
        : 'Unexpected spaces: ' + incorrectSpaces.join(', ')
  };
}