import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient, db, foundRow, sql, tables } from "@zoonk/db";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { after } from "next/server";
import { getTeamsJobKey } from "../teams/jobs";
import { type FollowUp } from "./follow-up-contract";
import { startFollowUps } from "./follow-up-starter";

// oxlint-disable-next-line complexity -- One case per follow-up kind, so TypeScript makes a new kind name its deduplication key.
function getFollowUpKey(followUp: FollowUp): string {
  switch (followUp.kind) {
    case "writeBrandCourse":
      return followUp.input.courseId;
    case "correctGivenQuestions":
      return followUp.input.itemId;
    case "draftCompanyLesson":
      return followUp.input.askId;
    case "drawTutorFigure":
      return followUp.input.figureIds[0];
    case "placeExamSkills":
      return followUp.input.id;
    case "settleTestOutPlans":
      return followUp.input.testOutId;
    case "settleSessionDay":
      return followUp.input.blockId;
    case "judgeGoalAudience":
    case "prepareGoal":
    case "prepareMockSupply":
    case "catchUpMockReplan":
    case "rebuildGoalCurriculum":
    case "refreshPath":
    case "rememberOnboarding":
    case "researchGoal":
      return followUp.input.goalId;
    case "prepareGoalLessons":
    case "prepareLevelTestBank":
      return followUp.input.goalId;
    case "replenishLevelTestChecks":
      return `${followUp.input.goalId}:${followUp.input.level}`;
    case "preparePlacementItems":
      return followUp.input.goalId;
    case "writeSecondTake": {
      const { contentOwner, skillId } = followUp.input;
      return contentOwner ? scopeCompanyKey({ ...contentOwner, key: skillId }) : skillId;
    }
    case "writeLesson": {
      const { input } = followUp;

      if ("deepeningChangeId" in input) {
        return `deepening:${input.deepeningChangeId}`;
      }

      return "lessonId" in input ? input.lessonId : `quick:${input.quickSkillId}`;
    }
    case "removeFiles": {
      const { files, folders, publicFolders } = followUp.input;
      return [...files, ...folders, ...publicFolders][0] ?? "";
    }
    case "rewriteLessons":
      return followUp.input.batchId;
    case "writeSentenceOrders":
      return followUp.input.lessonId;
    case "prepareContentFixMedia":
    case "voiceContentFix":
    case "repairExamGraphPlans":
      return followUp.input.fixId;
    // An admitted run is owed apart from an ask, so an ask from a write that read the map before
    // the admission committed can't replace the run the learner was charged for.
    case "makeChapterMindMap":
      return followUp.input.launch
        ? `${followUp.input.chapterId}:launch`
        : followUp.input.chapterId;
    case "makeMindMap":
      return followUp.input.learnerMapId;
    case "classifyMistakeCause":
      return followUp.input.mistakeId;
    case "findRoleBrands":
      return createHash("sha256").update(followUp.input.keys.join(",")).digest("hex");
    case "findMistakePattern":
      return followUp.input.language;
    case "checkFactSensitivity": {
      const wording = createHash("sha1").update(followUp.input.statement).digest("hex");
      return `${followUp.input.factId}:${wording}`;
    }
    case "voiceWord":
      return followUp.input.wordId;
    case "checkSpeechClip":
      return followUp.input.assetId;
    case "updateLessonsShowing":
      return followUp.input.id;
    case "gradeMockEssays":
    case "settleMock":
    case "writeSpeakingPaper":
      return followUp.input.mockId;
    case "answerResearchUpload":
      return followUp.input.answerId;
    case "checkUploadVisibility":
    case "readUpload":
      return followUp.input.sourceId;
    case "readJobsPage":
      return followUp.input.organizationId;
    case "readBrandDocument":
      return followUp.input.documentId;
    case "teams":
      return getTeamsJobKey(followUp.input);
    case "endWebPlusBesideStore":
      return "webPlus";
    case "expirePersonPage":
    case "keepGooglePhoto":
      return "page";
    case "suggestProfileTools":
      return "profile";
    case "askToCancelSecondStorePlus":
      return followUp.input.subscriptionId;
    default:
      return followUp satisfies never;
  }
}

function askFor({
  db: client,
  followUp,
  requestedAt,
  userId,
}: {
  db: TransactionClient;
  followUp: FollowUp;
  requestedAt: Date;
  userId: string;
}) {
  const { input, kind } = followUp;
  const key = getFollowUpKey(followUp);

  return client
    .insert(tables.followUps)
    .values({ input, key, kind, requestedAt, userId })
    .onConflictDoUpdate({
      set: {
        failedAt: null,
        input,
        requestedAt,
        revision: sql`${tables.followUps.revision} + ${1}`,
      },
      target: [tables.followUps.userId, tables.followUps.kind, tables.followUps.key],
    })
    .returning()
    .then(foundRow);
}

type FollowUpRequest = {
  db?: TransactionClient;
  followUps: readonly FollowUp[];
  keepExisting?: boolean;
  userId: string;
};

/**
 * Pass the transaction that decides the write, so a rolled-back write owes nothing. The same work
 * still pending is asked again instead of added twice. `userId` must come from the capability that
 * authorized the write.
 */
export async function recordFollowUps({
  db: client = db,
  followUps,
  keepExisting = false,
  userId,
}: FollowUpRequest): Promise<void> {
  if (followUps.length === 0) {
    return;
  }

  const requestedAt = new Date();

  if (keepExisting) {
    if (followUps.length > 0) {
      await client
        .insert(tables.followUps)
        .values(
          followUps.map((followUp) => ({
            ...followUp,
            key: getFollowUpKey(followUp),
            requestedAt,
            userId,
          })),
        )
        .onConflictDoNothing();
    }

    return;
  }

  await Promise.all(
    followUps.map((followUp) => askFor({ db: client, followUp, requestedAt, userId })),
  );
}

export type OweFollowUps = (request: FollowUpRequest) => Promise<void>;

export async function oweFollowUps(request: FollowUpRequest): Promise<void> {
  await recordFollowUps(request);

  if (request.followUps.length > 0) {
    after(() => startFollowUps(request.userId));
  }
}
