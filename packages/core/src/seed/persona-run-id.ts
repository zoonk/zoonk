/** A capture-only run belongs to one seeded goal or lesson. */
export function personaRunId(id: string): string {
  return `persona-wait-${id}`;
}

/** The run of the questions `--state mock-in-progress` writes for its copies' own sittings. */
export const SEEDED_MOCK_RUN_ID = "persona-mock";
