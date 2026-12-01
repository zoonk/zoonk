/** A capture-only run belongs to one seeded goal or lesson. */
export function personaRunId(id: string): string {
  return `persona-wait-${id}`;
}

/** Only persona copies' own mock questions carry it, so removing the copies can delete them all. */
export const SEEDED_MOCK_RUN_ID = "persona-mock";
