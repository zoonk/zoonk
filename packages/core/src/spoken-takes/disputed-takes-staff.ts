import "server-only";
import { type Filter, db } from "@zoonk/db";
import { getStaffActor } from "../staff/get-staff-actor";
import { type StaffResult, staffRead } from "../staff/read";
import {
  findListenableTake,
  listenableTakesWhere,
  streamDisputedRecording,
} from "./_utils/disputed-take-views";
import {
  type DisputedTakeRecording,
  type LabeledDisputedTakesPage,
  labeledDisputedTakesInputSchema,
} from "./spoken-take-contract";

const PAGE_SIZE = 100;

/** Takes a listener judged; an unusable recording has nothing to grade. */
function gradableTakesWhere(now: Date) {
  return {
    ...listenableTakesWhere(now),
    label: { in: ["understandable" as const, "notUnderstandable" as const] },
  } satisfies Filter<"spokenTakes">;
}

/**
 * Labeled takes with a kept recording that are still within retention, for the grader eval, from a
 * staff CLI token with `staff:read`. Unusable ones are left out. `input` is
 * `labeledDisputedTakesInputSchema`: the previous page's `nextCursor`, if any.
 */
export function listLabeledDisputedTakesForStaff(
  input: () => Promise<unknown>,
): Promise<StaffResult<LabeledDisputedTakesPage>> {
  return staffRead({
    call: { verb: "listDisputedTakes" },
    input,
    run: async ({ cursor }) => {
      const rows = await db.query.spokenTakes.findMany({
        limit: PAGE_SIZE + 1,
        orderBy: { id: "asc" },
        where: { ...gradableTakesWhere(new Date()), ...(cursor && { id: { gt: cursor } }) },
      });

      const page = rows.slice(0, PAGE_SIZE);

      const takes = page.flatMap((take) =>
        take.label === "understandable" || take.label === "notUnderstandable"
          ? [
              {
                flaggedWords: take.flaggedWords,
                id: take.id,
                label: take.label,
                language: take.language,
                learnerLanguage: take.userLanguage,
                mediaType: take.mediaType,
                targetText: take.targetText,
                unscoredWords: take.unscoredWords,
              },
            ]
          : [],
      );

      const nextCursor = rows.length > PAGE_SIZE ? (page.at(-1)?.id ?? null) : null;
      return { data: { nextCursor, takes }, rows: takes.length };
    },
    schema: labeledDisputedTakesInputSchema,
  });
}

/** Streams one labeled take's recording for a staff CLI token, audited. */
export async function readDisputedTakeRecordingForStaff(
  takeId: string,
): Promise<
  DisputedTakeRecording | { status: "forbidden" | "missingScope" | "notFound" | "unauthorized" }
> {
  const actor = await getStaffActor();

  if (actor.status !== "ready") {
    return { status: actor.status };
  }

  const take = await findListenableTake(takeId, new Date());
  const gradable = take?.label === "understandable" || take?.label === "notUnderstandable";

  return take && gradable ? streamDisputedRecording({ actor, take }) : { status: "notFound" };
}
