import { type AcademyWork } from "@zoonk/core/brands/academy/owe-academy";
import { getWorkflowMetadata, sleep } from "workflow";
import { start } from "workflow/api";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { repeatUntil } from "../../_shared/repeat-until";
import { waitForRunToken } from "../../_shared/run-token";
import { settleEach } from "../../_shared/workflow-report";
import { holdPageWorkStep, settleHoldStep } from "../steps/hold-steps";
import { sendReadyMailStep } from "../steps/setup-mail-steps";
import { brandWordsWorkflow } from "../words/brand-words-workflow";
import { firstLessonWorkflow } from "./first-lesson-workflow";
import {
  checkAcademyGroupStep,
  draftAcademyStep,
  drawCoursePictureStep,
  endAcademyWorkStep,
  isMaterialArrivingStep,
  placeAcademyStep,
  publishAcademyGroupStep,
  saveTranslatedAcademyStep,
  takeAcademyWorkStep,
  takeSetupFindingsStep,
  translateAcademyStep,
} from "./steps";

/** One writing, its checks, about 15 pictures and the page's other languages. */
const ACADEMY_MICROS = 400_000;

const MATERIAL_POLL = "5s";
/** Past five minutes, the courses are written from what was read by then. */
const MAX_MATERIAL_POLLS = 60;

type Run = { holdId: string | null; organizationId: string; runId: string };
type Draft = NonNullable<Awaited<ReturnType<typeof draftAcademyStep>>>;
type Group = Parameters<typeof checkAcademyGroupStep>[0]["group"];

/** Some of the page's ideas, or one product's own list, show once their lines pass. Their pictures follow. */
async function publishGroup({
  draft,
  group,
  language,
  run,
}: {
  draft: Draft;
  group: Group;
  language: string;
  run: Run;
}): Promise<void> {
  const checked = await checkAcademyGroupStep({ ...run, draft, group });

  const courses = await deliverCourseContent(
    publishAcademyGroupStep({
      draft,
      group: checked,
      language,
      organizationId: run.organizationId,
    }),
  );

  // A course without its picture is still a course, so a failed one is reported and stops nothing.
  await settleEach(
    Object.fromEntries(
      courses.map((course, index) => [
        `picture ${index + 1}`,
        deliverCourseContent(drawCoursePictureStep({ ...run, course })),
      ]),
    ),
  );
}

/** The products it wrote for: one taken off the page meanwhile isn't among them. */
async function writeCourses(run: Run, work: AcademyWork): Promise<string[]> {
  const draft = await draftAcademyStep({ ...run, work });

  if (!draft) {
    return [];
  }

  const { language } = work;
  const { organizationId } = run;

  const groups = await deliverCourseContent(placeAcademyStep({ draft, language, organizationId }));

  // oxlint-disable-next-line zoonk/no-silent-catch -- Every group gets its turn, then the first failure is thrown.
  const results = await Promise.allSettled(
    groups.map((group) => publishGroup({ draft, group, language, run })),
  );

  const failed = results.find((result) => result.status === "rejected");

  if (failed) {
    throw failed.reason;
  }

  return draft.products.map((product) => product.id);
}

async function translateCourses(run: Run, work: AcademyWork): Promise<string[]> {
  const { productIds, translated } = await translateAcademyStep({ ...run, work });

  if (translated) {
    await deliverCourseContent(
      saveTranslatedAcademyStep({
        language: work.language,
        organizationId: run.organizationId,
        translated,
      }),
    );
  }

  return productIds;
}

/** What a run took is settled either way, so nobody pays for it again without asking. */
async function settleWork({
  run,
  work,
  write,
}: {
  run: Run;
  work: AcademyWork;
  write: (run: Run, work: AcademyWork) => Promise<string[]>;
}): Promise<void> {
  const end = { language: work.language, organizationId: run.organizationId, runId: run.runId };

  const settle = (productIds: string[] | null) =>
    deliverCourseContent(endAcademyWorkStep({ ...end, productIds }));

  try {
    await settle(await write(run, work));
  } catch (error) {
    await settle(null);
    throw error;
  }
}

/** Its owners hear once there's something to look over, even when part of it couldn't be written. */
async function writeMain(run: Run, work: AcademyWork): Promise<void> {
  try {
    await settleWork({ run, work, write: writeCourses });
  } finally {
    await sendReadyMailStep(run.organizationId);
    await start(firstLessonWorkflow, [run.organizationId]);
  }
}

/**
 * Writes the courses a company's page is owed, from everything it has shared by now: its main
 * language first, then the others from it, and what the page says about them after. Runs for one
 * company take turns, and one that finds nothing owed goes on to its first lesson.
 */
export async function academyWorkflow(organizationId: string): Promise<void> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  await waitForRunToken(`brand-academy:${organizationId}`);

  await repeatUntil({
    done: (isArriving) => !isArriving,
    run: () => isMaterialArrivingStep(organizationId),
    times: MAX_MATERIAL_POLLS,
    wait: () => sleep(MATERIAL_POLL),
  });

  await deliverCourseContent(takeSetupFindingsStep(organizationId));

  const take = (wants: "main" | "others") =>
    deliverCourseContent(takeAcademyWorkStep({ organizationId, runId, wants }));

  const [main] = await take("main");
  const others = main ? [] : await take("others");

  if (!main && others.length === 0) {
    await start(firstLessonWorkflow, [organizationId]);
    await start(brandWordsWorkflow, [organizationId]);
    return;
  }

  const holdId = await holdPageWorkStep({
    costMicros: ACADEMY_MICROS,
    id: `academy:${runId}`,
    organizationId,
  });

  const run = { holdId, organizationId, runId };

  try {
    if (main) {
      await writeMain(run, main);
    }

    const works = main ? await take("others") : others;

    await settleEach(
      Object.fromEntries(
        works.map((work) => [work.language, settleWork({ run, work, write: translateCourses })]),
      ),
    );
  } finally {
    await start(brandWordsWorkflow, [organizationId]);

    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}
