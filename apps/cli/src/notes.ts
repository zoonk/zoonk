import { isJsonObject } from "../../../packages/utils/src/json.ts";

export type Note = (body: Record<string, unknown>) => string;

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((entry) => isJsonObject(entry)) : [];
}

function fixes(count: number): string {
  return count === 1 ? "1 fix" : `${String(count)} fixes`;
}

function proposed(body: Record<string, unknown>, undoing: boolean): string {
  const proposals = records(body.fixes);
  const [only] = proposals;
  const one = proposals.length === 1;
  const reviewUrl = one ? only?.reviewUrl : body.reviewUrl;
  const what = undoing ? `undoing ${fixes(proposals.length)}` : fixes(proposals.length);

  return (
    `Proposed ${what}${one ? "" : " to review together"}. Nothing changes until a staff person ` +
    `approves ${one ? "it" : "them"} in Admin: ${String(reviewUrl)}`
  );
}

export const proposalNote: Note = (body) => proposed(body, false);

export const revertNote: Note = (body) => proposed(body, true);

export const withdrawalNote: Note = (body) => {
  const withdrawn = typeof body.withdrawn === "number" ? body.withdrawn : 0;
  const decided = records(body.fixes).filter((fix) => fix.status !== "withdrawn").length;

  return [
    withdrawn > 0
      ? `Withdrew ${fixes(withdrawn)}, so nobody will review ${withdrawn === 1 ? "it" : "them"}. The content didn't change.`
      : "Already withdrawn. Nothing changed.",
    decided > 0 &&
      `${fixes(decided)} ${decided === 1 ? "was" : "were"} already decided and ${decided === 1 ? "stays as it is" : "stay as they are"}.`,
  ]
    .filter(Boolean)
    .join(" ");
};

export const planNote: Note = (body) =>
  `Nothing changed yet. The form is filled in, and it needs your passkey: ${String(body.approveUrl)}`;

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : [];
}

function openings(count: number): string {
  return count === 1 ? "1 opening" : `${String(count)} openings`;
}

export const sampleOpeningsNote: Note = (body) => {
  if (Array.isArray(body.writing)) {
    const skipped = strings(body.skipped).length;

    return [
      body.writing.length > 0
        ? `Writing ${openings(body.writing.length)}; each shows in the lessons to try once written, in a few minutes.`
        : "Nothing new to write.",
      skipped > 0 && `Skipped ${openings(skipped)} already written or being written.`,
    ]
      .filter(Boolean)
      .join(" ");
  }

  const toWrite = strings(body.toWrite);

  if (toWrite.length === 0) {
    return "Every opening the lessons to try would show is written or being written.";
  }

  return (
    `${openings(toWrite.length)} to write, about $${Number(body.estimatedCostUsd).toFixed(2)}. To write them all: ` +
    `pnpm zoonk staff write-sample-openings --apply ${toWrite.join(" ")}`
  );
};
