import { withDrawings } from "@zoonk/core/library/items/heard-drawings";
import { type QuestionsRun } from "@zoonk/core/schools/content/writing-run";
import { getWorkflowMetadata } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { reportFromWorkflow, settle } from "../_shared/workflow-report";
import { voiceSharedClip } from "../audio/voice-shared-clip";
import { drawLooks } from "../icons/draw-looks";
import { toLookNeedsStep } from "../icons/steps/look-icon-steps";
import { drawCheckedPicture } from "../images/steps/lesson-image-steps";
import { type KeepAnswer, keepOn } from "./keep-answer";
import { planItem, toStoredSkills } from "./plan-item";
import { endWritingStep, storeWrittenStep } from "./steps/content-steps";
import {
  checkHeardQuestionsStep,
  checkQuestionsStep,
  draftHeardQuestionsStep,
  isHeardQuestionClearStep,
  listSilentLinesStep,
  planHeardDrawingsStep,
  storeHeardQuestionsStep,
  storeQuestionsStep,
  writeQuestionsStep,
} from "./steps/question-steps";

/** What a check drops is written once more, and a skill that loses them twice is one a person looks at. */
const MOST_ROUNDS = 2;

type Round = {
  analytics: { schoolId?: string; writingId: string };
  count: number;
  keep: KeepAnswer;
  lessonId: string | null;
  round: number;
  skillId: string;
  stage: QuestionsRun["stage"];
};

/** How many went in the bank. */
async function writeForReaders({
  analytics,
  count,
  keep,
  round,
  skillId,
  stage,
}: Round): Promise<number> {
  const written = await keep(`questions:${round}`, (at) =>
    writeQuestionsStep({ analytics, count, skillId, stage }, at),
  );

  const items = await keep(`keys:${round}`, (at) => checkQuestionsStep({ analytics, written }, at));
  return storeQuestionsStep({ count, items, skillId, stage, written });
}

/** The same for a child who hears them: its pictures are drawn and its lines said before it's anybody's. */
async function writeForListeners({
  analytics,
  count,
  keep,
  lessonId,
  round,
  skillId,
}: Round & { lessonId: string }): Promise<number> {
  const { workflowRunId } = getWorkflowMetadata();
  const pictured = { contentScope: "shared" as const, traceId: workflowRunId, ...analytics };

  const drafts = await keep(`heard:${round}`, (at) =>
    draftHeardQuestionsStep({ analytics, count, lessonId, skillId }, at),
  );

  const kept = await keep(`heard-keys:${round}`, (at) =>
    checkHeardQuestionsStep({ analytics, drafts }, at),
  );

  const { drawings, looks } = await planHeardDrawingsStep({
    analytics: pictured,
    lessonId,
    questions: kept,
  });

  // Things to count are drawn from their icon, so it comes first.
  await drawLooks({
    analytics: pictured,
    needs: looks.length > 0 ? await toLookNeedsStep(looks) : [],
    runId: workflowRunId,
  });

  const drawn = await Promise.all(
    drawings.map(async ({ key, request }) => ({
      assetId: (await drawCheckedPicture(request))?.assetId ?? null,
      key,
    })),
  );

  const filled = kept.flatMap((question) => withDrawings(question, drawn) ?? []);
  const drawnIds = drawn.flatMap(({ assetId }) => assetId ?? []);

  const clear = await Promise.all(
    filled.map((question, index) =>
      keep(`heard-pictures:${round}:${index}`, (at) =>
        isHeardQuestionClearStep({ analytics: pictured, drawnIds, question }, at),
      ),
    ),
  );

  const questions = filled.filter((_, index) => clear[index]);
  const { language, provenance } = drafts;
  const lines = await listSilentLinesStep({ language, questions });

  // One nobody could say leaves its question out, and holds no other back.
  await settle(
    "heardQuestionLines",
    lines.map((text) => voiceSharedClip({ analytics, language, mustSayText: true, text })),
  );

  return storeHeardQuestionsStep({ language, provenance, questions, skillId });
}

/** The skill they're on. A topic nobody has written anything of has its own found first, for everything after too. */
async function findSkill({ on, saved, writingId }: QuestionsRun): Promise<string | null> {
  if ("skillId" in on) {
    return on.skillId;
  }

  const planned = await planItem({ ids: [writingId], input: on.input, saved });
  await storeWrittenStep({ ...toStoredSkills({ ...on, planned }), lessons: [], plans: [] });
  return planned.skills.itemSkills.find(({ code }) => code === on.code)?.skillIds[0] ?? null;
}

/** A few questions on one skill, for everyone. What a teacher gets is in the bank as soon as it's checked. */
export async function writeQuestionSet(run: QuestionsRun): Promise<void> {
  const { count: asked, on, saved, schoolId, stage, writingId } = run;
  const ids = [writingId];
  const skillId = await findSkill(run);
  const lessonId = "skillId" in on ? on.lessonId : null;

  const write = (round: number, count: number) => {
    const given = {
      analytics: { schoolId, writingId },
      count,
      keep: keepOn({ ids, saved }),
      lessonId,
      round,
      skillId: skillId ?? "",
      stage,
    };

    if (stage !== "firstReaders") {
      return writeForReaders(given);
    }

    return lessonId ? writeForListeners({ ...given, lessonId }) : Promise.resolve(0);
  };

  const { total } = skillId
    ? await repeatUntil<{ rounds: number; total: number }>({
        done: (result) => result.total >= asked,
        run: async (previous) => {
          const { rounds, total: before } = previous ?? { rounds: 0, total: 0 };
          const added = await write(rounds, asked - before);
          return { rounds: rounds + 1, total: before + added };
        },
        times: MOST_ROUNDS,
      })
    : { total: 0 };

  await endWritingStep({ ids, state: total > 0 ? "written" : "stopped" });

  if (total < asked) {
    await reportFromWorkflow("Questions on a skill were held back", {
      details: { asked, written: total },
      tags: { "writing.id": writingId },
    });
  }
}
