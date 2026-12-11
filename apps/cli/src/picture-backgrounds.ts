import { type ApiRequest } from "./args.ts";
import { CliError } from "./errors.ts";

type SendJson = (request: ApiRequest) => Promise<Record<string, unknown>>;

function readPage(page: Record<string, unknown>) {
  const { checked, next, repaired, transparent } = page;

  if (
    typeof checked !== "number" ||
    typeof repaired !== "number" ||
    !Array.isArray(transparent) ||
    (next !== null && typeof next !== "string")
  ) {
    throw new CliError("Unexpected response for the picture background repair.");
  }

  return { checked, next, repaired, transparent: transparent.map(String) };
}

/** Walks every stored lesson picture a page at a time, reporting or repairing the transparent ones. */
export async function runPictureBackgrounds({ apply, send }: { apply: boolean; send: SendJson }) {
  const total = { checked: 0, repaired: 0, transparent: [] as string[] };
  let after: string | null = null;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the last picture of the one before.
    const body = await send({
      body: { apply, ...(after ? { after } : {}) },
      method: "POST",
      path: "/staff/picture-background-repair",
    });

    const page = readPage(body);

    total.checked += page.checked;
    total.repaired += page.repaired;
    total.transparent.push(...page.transparent);
    after = page.next;
  } while (after);

  return { applied: apply, ...total };
}
