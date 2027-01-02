import path from "node:path";
import { sha256 } from "@zoonk/utils/sha256";
import { acceptedReads, canAdjudicate, caseVotes } from "./evidence";
import { type Adjudication, adjudicationSchema } from "./schemas";
import { directory, loadComparison, writeRecord } from "./storage";

type ImportArgs = Omit<Adjudication, "blind" | "recordedAt"> & { taskId: string; id: string };

export async function importAdjudication({ taskId, id, ...ruling }: ImportArgs) {
  const adjudication = adjudicationSchema.parse({ ...ruling, blind: false });

  const comparison = await loadComparison(taskId, id);
  const previous = comparison.adjudications.find((entry) => entry.caseId === adjudication.caseId);

  const item = caseVotes(comparison, acceptedReads(comparison)).find(
    (entry) => entry.caseId === adjudication.caseId,
  );

  if (!item || (!item.adjudication && !canAdjudicate(comparison.manifest, item))) {
    throw new Error("The case must remain unresolved after every available family reads it.");
  }

  if (comparison.manifest.priorities.distribution === "shared" && !item.owner) {
    throw new Error("Read this case blind before ruling on it.");
  }

  if (
    item.adjudication?.direction === adjudication.direction &&
    item.adjudication.reason === adjudication.reason
  ) {
    return item.adjudication;
  }

  const file = path.join(
    directory(taskId, id),
    "adjudications",
    `${sha256(adjudication.caseId)}.json`,
  );

  return writeRecord(
    file,
    adjudicationSchema,
    { ...adjudication, recordedAt: previous ? previous.recordedAt : new Date().toISOString() },
    Boolean(previous),
  );
}
