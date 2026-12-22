import "server-only";
import { type OnboardingDraft, type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getOnboardingDraftsCacheTag } from "../../cache/tags";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../entitlements/_utils/entitlement-viewer";
import { claimAssistInWrite } from "../../entitlements/claim-usage";
import { type RefusedUsage, type UsageDecision } from "../../entitlements/contract";
import { findGuestGoalLimit } from "../../entitlements/find-guest-goal-limit";
import {
  type GoalClarification,
  MAX_CLARIFICATION_ANSWER_LENGTH,
  readClarifications,
} from "../../goals/goal-clarifications";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { findOwnSources } from "../../library/sources/own-sources";
import { getSession } from "../../users/get-session";
import {
  completeDraft,
  findOwnedDraft,
  loadDraftView,
  parseStoredUnderstanding,
  toDraftView,
} from "./_utils/onboarding-draft";
import { toPathDraftView } from "./_utils/path-draft-view";
import { invalidateReleasedSetup, releaseInWrite } from "./_utils/release-setup";
import { findCompletableUnderstanding, readingKey } from "./_utils/understanding-cache";
import { type GoalUnderstandingInput, type OnboardingDraftView } from "./onboarding-contract";

export type StartGoalUnderstandingResult =
  | { status: "conflict" }
  | RefusedUsage
  | { status: "unauthorized" }
  | { sourceIds: string[]; status: "materialUnavailable" }
  | { draft: OnboardingDraftView; status: "understanding" | "understood" };

type ReadingStart =
  | { status: "conflict" }
  | Exclude<UsageDecision, { status: "allowed" }>
  | { draft: OnboardingDraft; status: "cached" | "claimed" | "followed" };

type ReadingInput = GoalUnderstandingInput & {
  clarifications: GoalClarification[];
  answeredAt?: Date;
};

async function readInput({
  input,
  userId,
}: {
  input: GoalUnderstandingInput;
  userId: string;
}): Promise<ReadingInput | null> {
  const { answering } = input;

  if (!answering) {
    return { ...input, clarifications: [] };
  }

  const answer = answering.answer.trim();

  if (!answer || answer.length > MAX_CLARIFICATION_ANSWER_LENGTH || input.replacing) {
    return null;
  }

  const draft = await findOwnedDraft({ draftId: answering.draftId, userId });
  const read = draft?.status === "understood";

  // An earlier answer may change while the question after it is still being read: that reading
  // finishes unused, as a rewrite's old one does.
  if (!draft || !(read || (draft.status === "understanding" && answering.turn !== undefined))) {
    return null;
  }

  const turns = readClarifications(draft.clarifications);
  const view = parseStoredUnderstanding(draft.understanding);
  const pending = view?.status === "unclear" ? view : null;
  const previous = answering.turn === undefined ? pending : turns[answering.turn];

  if (!previous) {
    return null;
  }

  const { question, choices } = previous;

  return {
    answeredAt: read ? draft.updatedAt : undefined,
    answering,
    clarifications: [...turns.slice(0, answering.turn), { answer, choices, question }],
    goal: draft.prompt,
    language: input.language,
    materialIntent: draft.materialIntent ?? undefined,
    sourceIds: draft.sourceIds,
    timeZone: input.timeZone ?? draft.timeZone,
  };
}

/**
 * An answer sent again after its draft was replaced, as a retry after a lost response is, follows
 * the draft that answer made. Another answer to the replaced draft still conflicts.
 */
async function findAnsweredDraft({
  input,
  userId,
}: {
  input: GoalUnderstandingInput;
  userId: string;
}): Promise<StartGoalUnderstandingResult | null> {
  const { answering } = input;

  if (!answering || (await findOwnedDraft({ draftId: answering.draftId, userId }))) {
    return null;
  }

  const drafts = await prisma.onboardingDraft.findMany({
    orderBy: { createdAt: "desc" },
    where: { language: input.language, organizationId: null, prompt: input.goal, userId },
  });

  const answer = answering.answer.trim();

  const draft = drafts.find((item) => {
    const turns = readClarifications(item.clarifications);
    const turn = answering.turn ?? turns.length - 1;
    return turns.length === turn + 1 && turns[turn]?.answer === answer;
  });

  if (!draft) {
    return null;
  }

  const view = await loadDraftView(draft);
  return { draft: view, status: draft.status === "understood" ? "understood" : "understanding" };
}

type SentMaterial = Pick<OnboardingDraft, "materialIntent" | "sourceIds">;

function toDraftData({
  input,
  material,
  userId,
}: {
  input: ReadingInput;
  material: SentMaterial;
  userId: string;
}) {
  return {
    ...material,
    clarifications: input.clarifications,
    language: input.language,
    prompt: input.goal,
    timeZone: input.timeZone ?? "UTC",
    userId,
  };
}

function isSameMaterial(draft: SentMaterial, material: SentMaterial): boolean {
  return (
    draft.materialIntent === material.materialIntent &&
    draft.sourceIds.join(",") === material.sourceIds.join(",")
  );
}

async function findDraftBeingRead({
  input,
  material,
  tx,
  userId,
}: {
  input: ReadingInput;
  material: SentMaterial;
  tx: TransactionClient;
  userId: string;
}): Promise<OnboardingDraft | null> {
  const drafts = await tx.onboardingDraft.findMany({
    where: { language: input.language, organizationId: null, status: "understanding", userId },
  });

  const words = readingKey({ clarifications: input.clarifications, prompt: input.goal });

  return (
    drafts.find((draft) => readingKey(draft) === words && isSameMaterial(draft, material)) ?? null
  );
}

/**
 * The learner's lock makes finding the draft already reading these words and saving a new one a
 * single step, so two starts at once read the words once. Cached words need no new claim.
 */
async function startReading({
  input,
  material,
  userId,
  viewer,
  cached,
}: {
  cached: boolean;
  input: ReadingInput;
  material: SentMaterial;
  userId: string;
  viewer: EntitlementViewer | null;
}): Promise<ReadingStart> {
  const started = await writeLearnerChange<ReadingStart>(
    { planInputs: Boolean(input.replacing), userId },
    async (tx) => {
      if (input.answering && input.answeredAt) {
        const released = await tx.onboardingDraft.deleteMany({
          where: {
            goals: { none: { status: { not: "archived" } } },
            id: input.answering.draftId,
            status: "understood",
            updatedAt: input.answeredAt,
            userId,
          },
        });

        if (!released.count) {
          return unchanged({ status: "conflict" });
        }
      }

      if (input.replacing && viewer) {
        const release = await releaseInWrite(tx, viewer, input.replacing, "rewrite");

        if (release.status !== "allowed" && release.status !== "replayed") {
          return unchanged(release);
        }
      }

      const beingRead = await findDraftBeingRead({ input, material, tx, userId });

      if (beingRead) {
        const followed = { draft: beingRead, status: "followed" } as const;
        return input.replacing || input.answering ? followed : unchanged(followed);
      }

      const usage =
        viewer && !cached ? await claimAssistInWrite({ transaction: tx, viewer }) : null;

      if (usage && usage.status !== "allowed") {
        return unchanged(usage);
      }

      const draft = await tx.onboardingDraft.create({
        data: toDraftData({ input, material, userId }),
      });

      return { draft, status: usage ? "claimed" : "cached" };
    },
  );

  if ("draft" in started && (started.status !== "followed" || input.answering)) {
    revalidateCacheTags([
      ...(started.status === "claimed" ? [getAllowanceCacheTag(userId)] : []),
      getOnboardingDraftsCacheTag(userId),
    ]);
  }

  if (input.replacing && "draft" in started) {
    invalidateReleasedSetup(userId);
  }

  return started;
}

/**
 * Requires a session, including guests; understands this learner's recent words at once unless they
 * name an exam or come with material, follows the draft still reading the same words and material
 * (a retry after a lost response, a second tab), otherwise claims AI allowance and returns a draft
 * to start. Material that names none of the learner's uploads is refused, with its ids, before any
 * claim.
 */
export async function startGoalUnderstanding(
  request: GoalUnderstandingInput,
): Promise<StartGoalUnderstandingResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const input = await readInput({ input: request, userId: session.user.id });

  if (!input) {
    const answered = await findAnsweredDraft({ input: request, userId: session.user.id });
    return answered ?? { status: "conflict" };
  }

  const guestLimit = input.replacing ? null : await findGuestGoalLimit();

  if (guestLimit) {
    return { limit: guestLimit, status: "limitReached" };
  }

  const uploads = await findOwnSources({
    origin: "upload",
    sourceIds: input.sourceIds ?? [],
    userId: session.user.id,
  });

  if (uploads.unresolved.length > 0) {
    return { sourceIds: uploads.unresolved, status: "materialUnavailable" };
  }

  const material: SentMaterial = {
    materialIntent: uploads.resolved.length > 0 ? (input.materialIntent ?? null) : null,
    sourceIds: uploads.resolved,
  };

  // The words alone don't say what a reading with material found, so it's never reused.
  const cached =
    material.sourceIds.length > 0
      ? null
      : await findCompletableUnderstanding({
          language: input.language,
          normalizedPrompt: readingKey({
            clarifications: input.clarifications,
            prompt: input.goal,
          }),
          now: new Date(),
          userId: session.user.id,
        });

  const viewer = cached && !input.replacing ? null : await getEntitlementViewer();

  if ((!cached || input.replacing) && !viewer) {
    return { status: "unauthorized" };
  }

  const started = await startReading({
    cached: Boolean(cached),
    input,
    material,
    userId: session.user.id,
    viewer,
  });

  if (!("draft" in started)) {
    return started;
  }

  if (started.status !== "cached" || !cached) {
    return {
      draft: await toDraftView({ draft: started.draft, goalId: null }),
      status: "understanding",
    };
  }

  const understood = await completeDraft({
    draft: started.draft,
    exams: [],
    understanding: cached,
  });

  return { draft: await toDraftView({ draft: understood, goalId: null }), status: "understood" };
}

export async function startPathGoalUnderstanding(
  input: Parameters<typeof startGoalUnderstanding>[0],
) {
  const result = await startGoalUnderstanding(input);
  return "draft" in result ? { ...result, draft: toPathDraftView(result.draft) } : result;
}
