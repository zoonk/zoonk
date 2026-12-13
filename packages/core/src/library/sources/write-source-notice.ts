import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { generateSourceChangeNotice } from "@zoonk/ai/tasks/research/source-change-notice";
import { formatExamName } from "../../exams/exam-name";
import { type BlueprintContent } from "../exams/blueprint-contract";
import { type SourceChange } from "../exams/check-freshness";
import { type ExamIdentity } from "../exams/exam-identity";
import {
  type BlueprintNotice,
  isPastEdition,
  previewExamBlueprintChanges,
} from "../exams/save-exam-blueprint";
import { replaceSourceEdition } from "./replace-source-edition";
import { type ResearchAnalytics } from "./research-analytics";
import { recordSourceChangeNotice } from "./source-change-notices";
import { type SourceRequest } from "./source-lookup-identity";
import { readSourceEdition } from "./source-lookups";
import { type ReplacedEdition } from "./stored-research-sources";

async function draftNotice({
  analytics,
  changes,
  language,
  source,
  background,
}: {
  analytics: ResearchAnalytics;
  changes: string;
  language: string;
  source: string;
  background: boolean;
}) {
  const { data, provenance } = await generateSourceChangeNotice({
    analytics,
    changes,
    language,
    source,
    ...(background && { serviceTier: chooseServiceTier({ wait: "later" }) }),
  });

  return { message: data.message, provenance };
}

function formatChanges(changes: { after: unknown; before: unknown; field: string }[]): string {
  return JSON.stringify(changes, null, 2);
}

export async function writeBlueprintNotice({
  analytics,
  identity,
  reading,
}: {
  analytics: ResearchAnalytics;
  identity: ExamIdentity;
  reading: { content: BlueprintContent };
}): Promise<BlueprintNotice | null> {
  if (isPastEdition({ content: reading.content })) {
    return null;
  }

  const changes = await previewExamBlueprintChanges({ content: reading.content, identity });

  if (!changes || changes.length === 0) {
    return null;
  }

  return draftNotice({
    analytics,
    background: false,
    changes: formatChanges(changes),
    language: identity.language,
    source: formatExamName(identity),
  });
}

export async function recordSourceNotice({
  analytics,
  change,
}: {
  analytics: ResearchAnalytics;
  change: SourceChange;
}): Promise<string | null> {
  const { message, provenance } = await draftNotice({
    analytics,
    background: true,
    changes: change.change,
    language: change.language,
    source: change.title,
  });

  const notice = await recordSourceChangeNotice({
    contentHash: change.contentHash,
    fields: ["text"],
    language: change.language,
    message,
    previousHash: change.previousHash,
    provenance,
    revision: change.revision,
    sourceId: change.sourceId,
  });

  return notice?.id ?? null;
}

export type ReplacedSource = { edition: ReplacedEdition; sourceId: string };

/** Returns the edition that replaced it: another run's when that run replaced it first. */
export async function replaceEditionWithNotice({
  analytics,
  replaced,
  source,
  sourceId,
}: {
  analytics: ResearchAnalytics;
  replaced: ReplacedSource;
  source: SourceRequest;
  sourceId: string;
}): Promise<string> {
  const edition = await readSourceEdition(sourceId);

  if (!edition) {
    return replaced.sourceId;
  }

  const { message, provenance } = await draftNotice({
    analytics,
    background: true,
    changes: `A newer edition, "${edition.title}", replaced "${replaced.edition.title}".`,
    language: source.language,
    source: edition.title,
  });

  const result = await replaceSourceEdition({
    notice: { language: source.language, message, provenance },
    previousSourceId: replaced.sourceId,
    sourceId,
  });

  return result.sourceId;
}
