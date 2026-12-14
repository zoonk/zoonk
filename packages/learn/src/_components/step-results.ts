export type StepResult = { id: string; learnerPosition: number | null; position: number };

export function stepResults({
  expected,
  order,
}: {
  expected: readonly string[];
  order: readonly string[];
}): StepResult[] {
  return expected.map((id, index) => {
    const learnerIndex = order.indexOf(id);

    return {
      id,
      learnerPosition: learnerIndex === -1 ? null : learnerIndex + 1,
      position: index + 1,
    };
  });
}
