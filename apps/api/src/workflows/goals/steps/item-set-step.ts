import { type CallWait } from "@zoonk/ai/provider-options";
import { pickMockSetTargets } from "@zoonk/core/exams/mocks/prepare-mock-questions";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";
import {
  type ItemSetToStore,
  type WrittenSetItem,
} from "@zoonk/core/library/items/create-item-set";
import { type SetWrite, draftItemSet } from "@zoonk/core/library/items/draft-item-set";
import { type ItemSources } from "@zoonk/core/library/items/item-sources";
import { type ItemSetTarget, pickItemSetTargets } from "@zoonk/core/lookahead/item-set-targets";
import { storeKeyCheckedItemSet } from "../../_shared/item-set-steps";
import { readItemSetData } from "../read-item-set-data";
import { readItemSources } from "../read-item-sources";
import { screenMockSet } from "./mock-set-overlap";

/** Questions on one stimulus: enough to need reading it well, few enough for one sitting. */
const QUESTIONS_PER_SET = { multipleChoice: 3, trueFalse: 4 } as const;

type ItemSetWrite = { analytics?: ContentAnalytics; target: ItemSetTarget; workflowRunId: string };

export async function pickItemSetTargetsStep(goalId: string): Promise<ItemSetTarget[]> {
  "use step";

  return pickItemSetTargets({ goalId });
}

export async function pickMockSetTargetsStep(input: Parameters<typeof pickMockSetTargets>[0]) {
  "use step";
  return pickMockSetTargets(input);
}

async function writeItemSetStep(input: Parameters<typeof draftItemSet>[0]) {
  "use step";
  return draftItemSet(input);
}

/** A set whose first call asked for a drawing is written again around it. */
async function writeSet(write: SetWrite): Promise<ItemSetToStore<WrittenSetItem> | null> {
  const asked = await writeItemSetStep(write);

  if (!asked.request) {
    return asked.prepared;
  }

  const { kind, reading } = asked.request;

  const drawn = await writeItemSetStep({
    ...write,
    drawing: { asked: asked.provenance, family: kind, reading },
  });

  return drawn.prepared;
}

/**
 * The stored set's id; null when none passed its checks. With `sources`, the set is written from
 * what the caller read instead.
 */
export async function prepareItemSet({
  analytics,
  target,
  workflowRunId,
  goalId,
  sources: read,
  wait = "later",
}: ItemSetWrite & { goalId?: string; sources?: ItemSources; wait?: CallWait }): Promise<
  string | null
> {
  const [first] = target.skills;

  if (!first) {
    return null;
  }

  const context = toContentAnalytics({ analytics, scope: first, workflowRunId });
  const count = goalId ? target.skills.length : QUESTIONS_PER_SET[target.format];

  const [tables, sources] = await Promise.all([
    readItemSetData({ analytics, target, wait, workflowRunId }),
    read ??
      readItemSources({
        analytics,
        skills: target.skills,
        wait: goalId ? "later" : wait,
        workflowRunId,
      }),
  ]);

  const written = await writeSet({
    analytics: context,
    count,
    first,
    goalId,
    sources,
    tables,
    target,
    wait,
  });

  const set =
    goalId && written
      ? await screenMockSet({ goalId, set: written, wait, workflowRunId })
      : written;

  return storeKeyCheckedItemSet({ analytics: context, set, sources, wait });
}
