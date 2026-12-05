/** A staff repair of one goal: previews by default, applies with `--apply`. */
export function goalRepair(path: string) {
  return {
    arguments: 1,
    build: ([goalId]: string[], { apply }: { apply?: boolean }) =>
      ({
        name: "request",
        request: { body: { apply: apply === true, goalId }, method: "POST", path },
      }) as const,
    options: ["apply" as const],
  };
}

/** Counts the shared language skills owing a level or a main mode; `--apply` starts tagging them. */
export function skillTagsCommand(_args: string[], { apply }: { apply?: boolean }) {
  return {
    name: "request",
    request: {
      body: { apply: apply === true },
      method: "POST",
      path: "/staff/skill-tags-backfill",
    },
  } as const;
}
