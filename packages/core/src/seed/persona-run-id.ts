/** A capture-only run belongs to one seeded goal or lesson. */
export function personaRunId(id: string): string {
  return `persona-wait-${id}`;
}
