/** @public Next's E2E alias replaces only the paid check of a public page's words, and passes them all. */
export async function checkPageWordRows({ rows }: { rows: readonly string[] }) {
  if (process.env.E2E_TESTING !== "true") {
    throw new Error("The page words test checker is restricted to E2E builds.");
  }

  return { refused: rows.map(() => false), runs: [], systemPrompt: "" };
}
