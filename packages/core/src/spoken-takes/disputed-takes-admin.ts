import "server-only";
import { type Filter, countRows, prisma } from "@zoonk/db";
import { getRequestInstant } from "../learner/facts/request-instant";
import { getStaffSessionUser } from "../staff/_utils/staff-session";
import {
  auditDisputedTakeRead,
  findListenableTake,
  listenableTakesWhere,
  readGradedWords,
  streamDisputedRecording,
  toDisputedTakeDetail,
  toDisputedTakeRow,
} from "./_utils/disputed-take-views";
import {
  DISPUTED_TAKES_PAGE_SIZE,
  type DisputedTakeDetail,
  type DisputedTakeListInput,
  type DisputedTakeRecording,
  type DisputedTakeRow,
  disputedTakeLabelInputSchema,
  disputedTakeListInputSchema,
} from "./spoken-take-contract";

type AdminTakeResult<T> =
  | (T & { status: "ready" })
  | { status: "forbidden" | "notFound" | "unauthorized" };

const LABEL_STATES: Record<"labeled" | "unlabeled", Filter<"SpokenTake">> = {
  labeled: (take) => take.label.isNotNull(),
  unlabeled: (take) => take.label.isNull(),
};

/**
 * Disputed takes with a kept recording for the signed-in staff session: unlabeled ones oldest
 * dispute first, so a take close to deletion isn't buried, and the rest newest first. A take past
 * its retention is left out even before the sweep deletes it. Listing and counting log nothing;
 * reading one take does.
 */
export async function listDisputedTakesForAdmin(
  input: DisputedTakeListInput,
): Promise<AdminTakeResult<{ takes: DisputedTakeRow[]; total: number }>> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const { labelState, language, page } = disputedTakeListInputSchema.safeParse(input).data ?? {
    page: 1,
  };

  const matching = prisma.orm.public.SpokenTake.where(
    listenableTakesWhere(await getRequestInstant()),
  )
    .with((rows) => labelState && rows.where(LABEL_STATES[labelState]))
    .with((rows) => language && rows.where({ language }));

  const [takes, total] = await Promise.all([
    matching
      .orderBy(
        labelState === "unlabeled"
          ? [(take) => take.disputedAt.asc(), (take) => take.id.asc()]
          : [(take) => take.disputedAt.desc(), (take) => take.id.desc()],
      )
      .offset((page - 1) * DISPUTED_TAKES_PAGE_SIZE)
      .limit(DISPUTED_TAKES_PAGE_SIZE)
      .all(),
    countRows(matching),
  ]);

  return { status: "ready", takes: takes.map((take) => toDisputedTakeRow(take)), total };
}

/**
 * One disputed take with the grader's output and its label, if any. The grader's output comes with
 * the rest; the page keeps it out of sight until the listener saves a label. Each read is audited.
 */
export async function getDisputedTakeForAdmin(
  takeId: string,
): Promise<AdminTakeResult<{ take: DisputedTakeDetail }>> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const take = await findListenableTake(takeId, await getRequestInstant());

  if (!take) {
    return { status: "notFound" };
  }

  auditDisputedTakeRead({ actor: staff, event: "read", takeId: take.id });
  return { status: "ready", take: toDisputedTakeDetail(take) };
}

function findLabelProblem({
  flaggedWords,
  sentenceWords,
  unscoredWords,
}: {
  flaggedWords: string[];
  sentenceWords: string[];
  unscoredWords: string[];
}): string | null {
  const known = new Set(sentenceWords);
  const unknown = [...flaggedWords, ...unscoredWords].find((word) => !known.has(word));

  if (unknown) {
    return `"${unknown}" isn't a word of this sentence`;
  }

  const both = flaggedWords.find((word) => unscoredWords.includes(word));
  return both ? `"${both}" can't be both flagged and left out of the score` : null;
}

/**
 * Saves the staff listener's label. `input` is parsed with `disputedTakeLabelInputSchema`, and its
 * words must be words of the take's sentence. Saving again replaces the label. A label is staff's
 * note on a recording, not production content or anyone's account, so a staff session is enough.
 */
export async function labelDisputedTakeForAdmin(
  input: unknown,
): Promise<AdminTakeResult<{ take: DisputedTakeDetail }> | { message: string; status: "invalid" }> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const parsed = disputedTakeLabelInputSchema.safeParse(input);

  if (!parsed.success) {
    return {
      message: parsed.error.issues.map((issue) => issue.message).join("; "),
      status: "invalid",
    };
  }

  const { flaggedWords, label, takeId, unscoredWords } = parsed.data;
  const now = new Date();
  const take = await findListenableTake(takeId, now);

  if (!take) {
    return { status: "notFound" };
  }

  const sentenceWords = readGradedWords(take).map((word) => word.text);
  const problem = findLabelProblem({ flaggedWords, sentenceWords, unscoredWords });

  if (problem) {
    return { message: problem, status: "invalid" };
  }

  // The learner may delete their account, or retention may end, while staff decide.
  const count = await prisma.orm.public.SpokenTake.where(listenableTakesWhere(now))
    .where({ id: take.id })
    .updateAndCount({
      flaggedWords,
      label,
      labeledAt: now,
      labeledById: staff.userId,
      unscoredWords,
    });

  const labeled = count > 0 ? await findListenableTake(take.id, now) : null;

  if (!labeled) {
    return { status: "notFound" };
  }

  auditDisputedTakeRead({ actor: staff, event: "label", takeId: take.id });
  return { status: "ready", take: toDisputedTakeDetail(labeled) };
}

/**
 * Streams one kept recording for the signed-in staff session, audited. Serve it with
 * `Cache-Control: private, no-store`.
 */
export async function readDisputedTakeRecordingForAdmin(
  takeId: string,
): Promise<AdminTakeResult<DisputedTakeRecording>> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const take = await findListenableTake(takeId, new Date());
  return take ? streamDisputedRecording({ actor: staff, take }) : { status: "notFound" };
}
