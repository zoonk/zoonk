import { type SaveSheet } from "@zoonk/core/schools/tests/save-sheet";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { forget, keep, readKept } from "./kept-store";

/** One page of a test this phone read, on its way to the school. */
export type WaitingSheet = {
  className: string;
  input: SaveSheet;
  key: string;
  /** What was written in its boxes, by question, as data addresses. Its marks are in `input`, never a picture. */
  pictures: Record<string, string>;
};

const PREFIX = "sheet:";
const LOCK = "zoonk-schools-waiting-sheets";

let sheets: readonly WaitingSheet[] = [];
const listeners = new Set<() => void>();

export function getWaitingSheets(): readonly WaitingSheet[] {
  return sheets;
}

export function subscribeToSheets(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function show(next: readonly WaitingSheet[]) {
  sheets = next;
  listeners.forEach((listener) => listener());
}

/** In memory first, so the next page is read while this one is written down. */
export function putSheet(sheet: WaitingSheet): void {
  show([...sheets, sheet]);

  void safeAsync(() => keep(`${PREFIX}${sheet.key}`, sheet)).then(({ error }) => {
    if (error) {
      logWarning("A test this phone read is only in this page's memory:", error);
    }
  });
}

async function drop({ key }: WaitingSheet): Promise<void> {
  show(sheets.filter((one) => one.key !== key));
  const { error } = await safeAsync(() => forget(`${PREFIX}${key}`));

  if (error) {
    logWarning("A test that was sent stays on this phone until it expires:", error);
  }
}

/** Reads what an earlier visit of the same person left on this phone. */
export async function loadWaitingSheets(personIds: readonly string[]): Promise<void> {
  const { data: kept, error } = await safeAsync(() => readKept(PREFIX));

  if (error) {
    logWarning("This phone couldn't read the tests it kept:", error);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `putSheet` writes under this prefix.
  const every = (kept ?? []).map(({ value }) => value as WaitingSheet);

  const own = every.filter(
    ({ input, key }) => personIds.includes(input.by) && !sheets.some((one) => one.key === key),
  );

  show([...own, ...sheets]);
}

async function toForm({ input, key, pictures }: WaitingSheet): Promise<FormData> {
  const form = new FormData();
  form.set("key", key);
  form.set("sheet", JSON.stringify(input));

  for (const [questionId, address] of Object.entries(pictures)) {
    // oxlint-disable-next-line no-await-in-loop -- They're already in memory.
    const response = await fetch(address);
    // oxlint-disable-next-line no-await-in-loop -- The same.
    form.set(questionId, await response.blob(), "answer.webp");
  }

  return form;
}

type Answer = { reason?: string; status: string };

const NO_LINE: Answer = { status: "noLine" };
/** Nothing is wrong with the sheet: there's no line, or somebody has to do something first. */
const WAITS = new Set(["noLine", "otherPerson", "secondStepNeeded", "signedOut", "whyNeeded"]);

/** How a screen asks for what a closed term takes. With nobody at a screen, the sheet waits for one. */
type Ask = (send: (why?: string) => Promise<Answer>) => Promise<Answer>;

/** Turned down for good, with why. */
type Refused = { reason: string | undefined; sheet: WaitingSheet };

type Sent = { is: "done" | "waiting" } | { is: "refused"; reason: string | undefined };

async function sendSheet(sheet: WaitingSheet, ask: Ask): Promise<Sent> {
  const answer = await ask(async (why) => {
    const body = await toForm({ ...sheet, input: { ...sheet.input, ...(why && { why }) } });
    const sent = await noteAppWrite(postToApp<Answer>({ body, path: "/api/test-sheets" }));
    return sent ?? NO_LINE;
  });

  // Somebody else signed in on this phone. It stays for whoever read it.
  if (WAITS.has(answer.status) || (answer.reason && WAITS.has(answer.reason))) {
    return { is: "waiting" };
  }

  return answer.status === "ready" || answer.status === "held"
    ? { is: "done" }
    : { is: "refused", reason: answer.reason };
}

/** Sends every page this phone read, one at a time and one tab at a time. Returns the ones turned down. */
export async function sendWaitingSheets(ask: Ask = (send) => send()): Promise<Refused[]> {
  if (sheets.length === 0) {
    return [];
  }

  return navigator.locks.request(LOCK, async () => {
    const refused: Refused[] = [];

    for (const sheet of sheets) {
      // oxlint-disable-next-line no-await-in-loop -- A slow line carries one at a time.
      const outcome = await sendSheet(sheet, ask);

      if (outcome.is === "waiting" && !navigator.onLine) {
        return refused;
      }

      // One that can't get through waits its turn again, and never holds the ones behind it.
      if (outcome.is !== "waiting") {
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await drop(sheet);
      }

      if (outcome.is === "refused") {
        refused.push({ reason: outcome.reason, sheet });
      }
    }

    return refused;
  });
}

/** The classes whose tests would be lost if this phone forgot everything now. */
export function listSheetClasses(): string[] {
  return [...new Set(sheets.map(({ className }) => className))];
}

export function forgetSheets(): void {
  show([]);
}
