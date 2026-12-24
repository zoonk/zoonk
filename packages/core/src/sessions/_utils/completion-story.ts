import "server-only";
import {
  type Milestone,
  type TransactionClient,
  and,
  executeSql,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import {
  toOwnedCertificateFacts,
  withCertificateFacts,
} from "../../certificates/_utils/certificate-facts";
import { loadNextLevelOffer } from "../../goals/next-level-offer";
import { type NextLevelOffer } from "../../goals/next-level-offer-contract";
import { countChallengeWins } from "../../milestones/_utils/challenge-wins";
import { getTrapHunterBadge, pickCeremony } from "../../milestones/milestone-rules";
import { readBlockPayload } from "../block-payload";
import { type CompletionStory, type StoryBeat } from "../completion-story-contract";
import { type Mission } from "../missions";
import { type MissionKind } from "../missions/catalog";
import { getReached } from "../reached";
import { type StoryFacts } from "../story-facts";
import {
  certificateBeat,
  getEarnedMilestoneKeys,
  getLiveCertificate,
  getLiveMilestone,
  loadEarnedAwards,
  milestoneBeat,
} from "./story-awards";
import { getEndingBeats, inStoryOrder } from "./story-beats";
import { findLiveWeek, loadStudiedDay } from "./week-beat";

const LIVE_KINDS: ReadonlySet<StoryBeat["kind"]> = new Set(["certificate", "milestone", "week"]);

type MissionFacts = { completed: MissionKind[]; offered: Mission[] };

async function resolveStoryOpening(
  tx: TransactionClient,
  {
    opening,
    receipt,
    userId,
  }: { opening: StoryFacts["opening"]; receipt: Milestone | undefined; userId: string },
): Promise<StoryFacts["opening"]> {
  if (opening.kind !== "duelOutcome" || !receipt) {
    return opening;
  }

  return { ...opening, badgeId: receipt.id, wins: await countChallengeWins(userId, tx, receipt) };
}

/**
 * Call after the finish's ledger row is written. `offer` is where the goal in `facts.finishedGoalId`
 * goes on (`loadNextLevelOffer`): the caller loads it before it opens `tx`.
 */
export async function assembleStory(
  tx: TransactionClient,
  {
    completionId,
    facts,
    missions,
    offer,
    planItemId,
    progress,
    userId,
  }: {
    completionId: string;
    facts: Pick<
      StoryFacts,
      "certificateCodes" | "eventId" | "finishedBlock" | "glasses" | "opening" | "stageWon"
    >;
    missions?: MissionFacts;
    offer?: NextLevelOffer | null;
    planItemId?: string | null;
    progress: readonly Pick<StoryFacts, "brainPower" | "energy">[];
    userId: string;
  },
): Promise<CompletionStory> {
  const { glasses, week } = await loadStudiedDay(tx, {
    activityId: facts.eventId ?? completionId,
    completionId,
    userId,
  });

  const rewards = progress.map(({ brainPower }) => brainPower);
  const crossed = getEarnedMilestoneKeys(rewards, [...(facts.glasses ?? []), ...glasses]);

  const badge =
    planItemId &&
    facts.opening.kind === "duelOutcome" &&
    facts.opening.outcome === "won" &&
    facts.opening.wins === undefined
      ? getTrapHunterBadge(planItemId)
      : null;

  const awards = [...crossed, ...(badge ? [badge] : [])];

  const [milestones, certificates] = await loadEarnedAwards(tx, {
    awards,
    codes: facts.certificateCodes,
    userId,
  });

  const level = rewards
    .map((brainPower) => getReached({ brainPower, energy: { after: 0, before: 0 } }).level)
    .findLast((reached) => reached !== null);

  const energy = progress
    .map((crossing) => ({ change: crossing.energy, reached: getReached(crossing).energy ?? 0 }))
    .filter(({ reached }) => reached > 0)
    .toSorted((left, right) => right.reached - left.reached)[0];

  const receipt = milestones.find(({ kind }) => kind === "badge");
  const opening = await resolveStoryOpening(tx, { opening: facts.opening, receipt, userId });

  const earned = milestones.filter(({ kind }) => kind !== "badge");

  const collectionGlasses = earned.find(
    ({ key, kind }) => kind === "glasses" && ["halfMoon", "flipUp"].includes(key),
  );

  const milestone =
    collectionGlasses ?? pickCeremony(earned.map((row) => ({ ...row, shownAt: null })));

  const certificate = certificates[0];

  const beats = inStoryOrder([
    opening,
    week,
    level && { ...level, id: `level:${completionId}`, kind: "level" },
    energy && { ...energy, id: `energy:${completionId}`, kind: "energy" },
    missions && missions.completed.length > 0
      ? { ...missions, id: `missions:${completionId}`, kind: "missions" }
      : null,
    milestone && milestoneBeat(milestone),
    certificate && certificateBeat(toOwnedCertificateFacts(certificate)),
    ...getEndingBeats({ completionId, facts, offer }),
  ]);

  return { beats, completionId, version: 1 };
}

async function loadBlockOffer({ blockId, userId }: { blockId: string; userId: string }) {
  const block = await prisma.orm.public.StudySessionBlock.where((row) =>
    and(
      row.id.eq(blockId),
      row.session.some((session) => session.userId.eq(userId)),
    ),
  )
    .select("id", "payload")
    .firstOrThrow();

  const { story, storyFacts } = readBlockPayload(block);

  return !story && storyFacts?.finishedGoalId
    ? loadNextLevelOffer(storyFacts.finishedGoalId)
    : null;
}

export async function keepBlockStory({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<{ completedAt: Date | null; story?: CompletionStory }> {
  const offer = await loadBlockOffer({ blockId, userId });

  return prisma.transaction(async (tx) => {
    await queryRows(
      sql`SELECT id FROM study_session_blocks WHERE id = ${blockId}::uuid FOR UPDATE`,
      {},
      tx,
    );

    const block = await tx.orm.public.StudySessionBlock.where((row) =>
      and(
        row.id.eq(blockId),
        row.session.some((session) => session.userId.eq(userId)),
      ),
    )
      .select("completedAt", "id", "payload")
      .firstOrThrow();

    const { missionResult, planItemId, story, storyFacts } = readBlockPayload(block);

    if (story || !storyFacts) {
      return { completedAt: block.completedAt, story };
    }

    const stored = await assembleStory(tx, {
      completionId: blockId,
      facts: storyFacts,
      missions: missionResult?.story,
      offer,
      planItemId,
      progress: storyFacts.progress ?? [storyFacts],
      userId,
    });

    await executeSql(
      sql`
      UPDATE study_session_blocks
      SET payload = payload || jsonb_build_object('story', ${JSON.stringify(stored)}::jsonb)
      WHERE id = ${blockId}::uuid
    `,
      tx,
    );

    return { completedAt: block.completedAt, story: stored };
  });
}

/** A saved story with what changes after it was earned: awards not shown yet, and the reminder ask. */
export async function withLiveAwards({
  completedAt,
  story,
  timeZone,
  userId,
}: {
  completedAt: Date | null;
  story: CompletionStory;
  timeZone: string;
  userId: string;
}): Promise<CompletionStory> {
  const earnedMilestone = story.beats.find((beat) => beat.kind === "milestone");
  const earnedCertificate = story.beats.find((beat) => beat.kind === "certificate");

  const [milestones, certificate, week] = await Promise.all([
    prisma.orm.public.Milestone.where({ userId })
      .where((milestone) =>
        earnedMilestone
          ? milestone.id.eq(earnedMilestone.milestoneId)
          : and(
              milestone.kind.neq("badge"),
              milestone.shownAt.isNull(),
              ...(completedAt ? [milestone.earnedAt.lt(completedAt)] : []),
            ),
      )
      .all(),
    prisma.orm.public.Certificate.where({ userId })
      .where((row) =>
        earnedCertificate
          ? row.code.eq(earnedCertificate.code)
          : and(row.shownAt.isNull(), ...(completedAt ? [row.createdAt.lt(completedAt)] : [])),
      )
      .orderBy([(row) => row.createdAt.asc(), (row) => row.code.asc()])
      .with(withCertificateFacts)
      .first(),
    findLiveWeek({ completedAt, story, timeZone, userId }),
  ]);

  const saved = story.beats.filter((beat) => !LIVE_KINDS.has(beat.kind));

  return {
    ...story,
    beats: inStoryOrder([
      ...saved,
      week,
      getLiveMilestone({ earned: earnedMilestone, milestones }),
      getLiveCertificate({
        current: certificate ? toOwnedCertificateFacts(certificate) : null,
        earned: earnedCertificate,
      }),
    ]),
  };
}
