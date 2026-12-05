import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { type ApiRequest } from "./args.ts";
import { CliError } from "./errors.ts";

const PATH = "/staff/disputed-takes";

type SendJson = (request: ApiRequest) => Promise<Record<string, unknown>>;

type SendFile = (path: string) => Promise<Uint8Array>;

/**
 * Every labeled disputed take still kept, each with its recording as base64, for the grader eval
 * (`eval:spoken-grading --disputed`) to hold in memory: a page of takes at a time, then each one's
 * recording.
 */
export async function runDisputedTakes({ send, sendFile }: { send: SendJson; sendFile: SendFile }) {
  const takes: Record<string, unknown>[] = [];
  let cursor: string | null = null;

  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    // oxlint-disable-next-line no-await-in-loop -- Each page's cursor comes from the page before.
    const page = await send({ method: "GET", path: `${PATH}${query}` });

    if (
      !Array.isArray(page.takes) ||
      (page.nextCursor !== null && typeof page.nextCursor !== "string")
    ) {
      throw new CliError("Unexpected response for disputed takes.");
    }

    for (const take of page.takes) {
      if (!isJsonObject(take) || typeof take.id !== "string") {
        throw new CliError("Unexpected response for disputed takes.");
      }

      // oxlint-disable-next-line no-await-in-loop -- One recording at a time keeps the API's load flat.
      const audio = await sendFile(`${PATH}/${encodeURIComponent(take.id)}/recording`);
      takes.push({ ...take, audio: Buffer.from(audio).toString("base64") });
    }

    cursor = page.nextCursor;
  } while (cursor);

  return { takes };
}
