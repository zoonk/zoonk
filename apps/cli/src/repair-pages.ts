import { CliError } from "./errors.ts";
import { type ApiRequest } from "./http.ts";

type SendJson = (request: ApiRequest) => Promise<Record<string, unknown>>;

type Totals = Record<string, number | unknown[]>;

function addPage({
  page,
  path,
  totals,
}: {
  page: Record<string, unknown>;
  path: string;
  totals: Totals;
}) {
  for (const [key, value] of Object.entries(page).filter(([name]) => name !== "next")) {
    const total = totals[key];

    if (typeof value === "number" && (total === undefined || typeof total === "number")) {
      totals[key] = (total ?? 0) + value;
    } else if (Array.isArray(value) && (total === undefined || Array.isArray(total))) {
      totals[key] = [...(total ?? []), ...(value as unknown[])];
    } else {
      throw new CliError(`Unexpected response from ${path}.`);
    }
  }
}

/**
 * Runs a release repair page by page, each starting after the last row of the one before, and adds
 * up its counts and lists.
 */
export async function runRepairPages({
  apply,
  body,
  path,
  send,
}: {
  apply: boolean;
  body?: Record<string, unknown>;
  path: string;
  send: SendJson;
}) {
  const totals: Totals = {};
  let after: string | null = null;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the last row of the one before.
    const page = await send({
      body: { ...body, apply, ...(after ? { after } : {}) },
      method: "POST",
      path,
    });

    const { next } = page;

    if (next !== null && typeof next !== "string") {
      throw new CliError(`Unexpected response from ${path}.`);
    }

    addPage({ page, path, totals });
    after = next;
  } while (after);

  return { applied: apply, ...totals };
}
