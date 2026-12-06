import { EvaluationTimeoutError } from "@zoonk/ai/evaluate/evaluation-timeout";
import {
  generateCourseOutline,
  streamCourseOutline,
} from "@zoonk/ai/tasks/curriculum/course-outline";
import { type generateSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph";
import {
  type TeachingChaptersParams,
  findTeachingChapters,
} from "@zoonk/ai/tasks/curriculum/teaching-chapters";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { trackServerEvent } from "@zoonk/core/analytics/server";
import { toGoalPlanGraph } from "@zoonk/core/library/curriculum/goal-plan-graph";
import { listSkillExtensions } from "@zoonk/core/library/curriculum/skill-extensions";
import { askForLessons, endLessonsAsk } from "@zoonk/core/lookahead/lessons-ask";
import { OUTLINE_AHEAD_DAYS } from "@zoonk/core/lookahead/outline-ahead";
import { createGoalPlan } from "@zoonk/core/plans/create-goal-plan";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import * as logger from "@zoonk/utils/logger";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { getWorkflowMetadata, sleep } from "workflow";
import { getRun, start } from "workflow/api";
import { listDayStandIns } from "../../../../../packages/core/src/lookahead/outline-window";
import { getDayOutlines } from "../../../../../packages/core/src/sessions/_utils/outlining-stand-ins";
import { mockHookConflict, workflowWriteMock } from "../../../mocks/workflow";
import { mockLastRunEvent } from "../../../mocks/workflow-runtime";
import { courseContentNotificationWorkflow } from "../_shared/course-content-notification-workflow";
import { recordedOutput, replayStreamedOutline, taskResult } from "../_test-utils/recorded-outputs";
import { getStartMock } from "../_test-utils/start-mock";
import { courseDetailsWorkflow, courseIconWorkflow } from "./course-details-workflow";
import { courseOutlineWorkflow } from "./course-outline-workflow";
import { saveOutlineChapterStep, writeOutlineBandStep } from "./steps/course-outline-steps";

type SkillGraph = Awaited<ReturnType<typeof generateSkillGraph>>["data"];
type CourseOutline = Awaited<ReturnType<typeof generateCourseOutline>>["data"];

const recordedGraph = recordedOutput<SkillGraph>("skill-graph");
let recordedOutline: CourseOutline;

const scope = {
  generalGoal: "Understand how vaccines work",
  language: "en",
  ownerId: null,
  targetLanguage: null,
};

const MAX_ASK_ROUNDS = 10;

async function planWaitingGoal(
  idsByKey: Record<string, string>,
  { setupComplete = true }: { setupComplete?: boolean } = {},
) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: setupComplete
      ? { answered: ["purpose", "level", "targetDate", "buddy", "placement", "schedule"] }
      : { answered: [] },
    userId: user.id,
  });

  await prisma.plan.create({
    data: { goalId: goal.id, settings: { startDate: new Date().toISOString().slice(0, 10) } },
  });

  await createGoalPlan({
    goalId: goal.id,
    graph: toGoalPlanGraph({ courseIdsByKey: {}, graph: recordedGraph, idsByKey }),
  });

  return goal;
}

async function waitingGoal(options: { setupComplete?: boolean } = {}) {
  const skills = await Promise.all(
    recordedGraph.skills.map((skill) =>
      skillFixture({ description: skill.description, name: skill.name }),
    ),
  );

  const idsByKey = Object.fromEntries(
    recordedGraph.skills.map((skill, index) => [skill.key, skills[index]?.id ?? ""]),
  );

  const goal = await planWaitingGoal(idsByKey, options);

  const bandSkills = recordedGraph.skills.map((skill) => ({
    description: skill.description,
    id: idsByKey[skill.key] ?? "",
    key: skill.key,
    name: skill.name,
  }));

  return { bandSkills, goal, idsByKey };
}

async function markPlanUntil({
  planId,
  signal,
}: {
  planId: string;
  signal: AbortSignal;
}): Promise<number> {
  if (signal.aborted) {
    return 0;
  }

  await prisma.$executeRaw`UPDATE plans SET input_version = input_version + 1 WHERE id = ${planId}::uuid`;
  return 1 + (await markPlanUntil({ planId, signal }));
}

function outlineOneChapter() {
  const oneChapter = { ...recordedOutline, chapters: recordedOutline.chapters.slice(0, 1) };

  vi.mocked(generateCourseOutline).mockResolvedValue(taskResult(oneChapter));
  vi.mocked(streamCourseOutline).mockImplementation(replayStreamedOutline(oneChapter) as never);
}

function lessonItems(goalId: string) {
  return prisma.planItem.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", plan: { goalId } },
  });
}

function interviewChapter(title: string, skillKeys: string[]) {
  return {
    description: `${title}.`,
    lessons: ["Perguntas situacionais", "Resultados de um projeto", "Pontos fortes"].map(
      (lesson) => ({
        canDo: `Responder: ${lesson}`,
        description: `${lesson} em entrevistas.`,
        estimatedMinutes: 3,
        skills: [`${lesson} ${crypto.randomUUID().slice(0, 6)}`],
        title: `${lesson} ${title}`,
      }),
    ),
    objectives: ["Responder perguntas de entrevista"],
    skillKeys,
    title,
    tools: [],
  };
}

const ITALIAN_SCOPE = { generalGoal: null, language: "pt", ownerId: null, targetLanguage: "it" };

const ENEM_SCOPE = { ...ITALIAN_SCOPE, exams: [{ name: "ENEM", style: "Five-option items." }] };

async function writtenBand({
  chapters,
  courseId,
}: {
  chapters: { lessons: string[]; title: string }[];
  courseId: string;
}) {
  return Promise.all(
    chapters.map(async ({ lessons, title }, position) => {
      const chapter = await libraryChapterFixture({ language: "pt", targetLanguage: "it", title });

      const rows = await Promise.all(
        lessons.map((lesson) =>
          libraryLessonFixture({
            estimatedMinutes: 3,
            homeChapterId: chapter.id,
            language: "pt",
            targetLanguage: "it",
            title: lesson,
          }),
        ),
      );

      await Promise.all([
        courseChapterFixture({ chapterId: chapter.id, courseId, position }),
        prisma.chapterLesson.createMany({
          data: rows.map((lesson, index) => ({
            chapterId: chapter.id,
            lessonId: lesson.id,
            position: index,
          })),
        }),
      ]);

      return { chapter, lessons: rows };
    }),
  );
}

async function italianSkill(name: string) {
  return skillFixture({
    language: "pt",
    name: `${name} ${crypto.randomUUID().slice(0, 8)}`,
    targetLanguage: "it",
  });
}

function toSkillRef(skill: { description: string; id: string; name: string }) {
  return { description: skill.description, id: skill.id, key: skill.id, name: skill.name };
}

async function goalWaitingOn({
  courseId,
  lessons = 2,
  skillIds,
}: {
  courseId: string;
  lessons?: number;
  skillIds: string[];
}) {
  const [user, skills] = await Promise.all([
    userFixture(),
    prisma.skill.findMany({ where: { id: { in: skillIds } } }),
  ]);

  const goal = await goalFixture({
    details: { answered: ["reason", "level", "targetDate", "buddy", "placement", "schedule"] },
    kind: "language",
    language: "pt",
    primaryCourseId: courseId,
    targetLanguage: "it",
    userId: user.id,
  });

  await prisma.plan.create({
    data: { goalId: goal.id, settings: { startDate: new Date().toISOString().slice(0, 10) } },
  });

  await createGoalPlan({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Viagens" }],
      skills: skillIds.map((skillId) => ({
        area: "Italiano",
        courseIds: [courseId],
        lessons,
        name: skills.find((skill) => skill.id === skillId)?.name ?? "",
        phase: 0,
        skillId,
        weight: null,
      })),
    },
  });

  return goal;
}

async function askForNextChapters(goalId: string, round = 0): Promise<void> {
  const asks = await listSkillExtensions({ days: OUTLINE_AHEAD_DAYS, goalId });

  if (asks.length === 0 || round === MAX_ASK_ROUNDS) {
    return;
  }

  await Promise.all(
    asks.map((ask) =>
      courseOutlineWorkflow({ bands: ask.bands, courseId: ask.courseId, scope: ask.scope }),
    ),
  );

  await askForNextChapters(goalId, round + 1);
}

async function addLesson(chapterId: string) {
  const lesson = await libraryLessonFixture({ homeChapterId: chapterId });
  await chapterLessonFixture({ chapterId, lessonId: lesson.id, position: 0 });
}

async function readBand(courseId: string) {
  const placements = await prisma.courseChapter.findMany({
    include: {
      chapter: {
        select: {
          lessons: { orderBy: { position: "asc" }, select: { lessonId: true } },
          title: true,
        },
      },
    },
    orderBy: { position: "asc" },
    where: { courseId },
  });

  return placements.map(({ chapter }) => ({
    lessonIds: chapter.lessons.map((lesson) => lesson.lessonId),
    title: chapter.title,
  }));
}

function teachNothing(params: TeachingChaptersParams) {
  return taskResult(
    params.skills.map((skill) => ({
      after: params.chapters.length,
      chapter: null,
      key: skill.key,
    })),
  );
}

async function writeAfterEarlyAttempt(firstStatus: "completed" | "failed") {
  const [{ bandSkills }, course] = await Promise.all([
    waitingGoal(),
    courseFixture({ outlineStatus: "running", title: "Immunology" }),
  ]);

  const first = await libraryChapterFixture({ level: "overview", outlineStatus: firstStatus });

  await courseChapterFixture({
    chapterId: first.id,
    courseId: course.id,
    level: "overview",
    position: 0,
  });

  const band = await writeOutlineBandStep({
    courseId: course.id,
    plan: {
      country: null,
      courseTitle: course.title,
      extensions: [],
      isNewBand: true,
      level: "overview",
      material: null,
      nextPosition: 0,
      otherChapterTitles: [],
      product: null,
      skills: bandSkills,
      taughtElsewhere: [],
      withoutTools: false,
    },
    scope,
    waitedSkillId: bandSkills[0]?.id,
    workflowRunId: "outline-run",
  });

  return { band, course, first };
}

describe(courseOutlineWorkflow, () => {
  beforeEach(() => {
    const testId = crypto.randomUUID();
    const outline = recordedOutput<CourseOutline>("course-outline");

    recordedOutline = {
      ...outline,
      chapters: outline.chapters.map((chapter) => ({
        ...chapter,
        lessons: chapter.lessons.map((lesson) => ({
          ...lesson,
          skills: lesson.skills.map((name) => `${name} ${testId}`),
        })),
      })),
    };

    vi.mocked(generateSearchTerms)
      .mockReset()
      .mockImplementation(
        async ({ subjects }) =>
          taskResult({
            subjects: subjects.map(() => ({ terms: [`zq${crypto.randomUUID().slice(0, 8)}`] })),
          }) as never,
      );

    vi.mocked(decideLibraryIdentity).mockReset().mockResolvedValue({ match: null, verdicts: [] });
    vi.mocked(generateCourseOutline).mockReset().mockResolvedValue(taskResult(recordedOutline));

    vi.mocked(streamCourseOutline)
      .mockReset()
      .mockImplementation(replayStreamedOutline(recordedOutline) as never);

    vi.mocked(findTeachingChapters)
      .mockReset()
      .mockImplementation(async (params) => teachNothing(params));
  });

  describe("on a band other learners already use", () => {
    it("teaches a later goal's skill through the chapter that already covers it, writing no chapter", async () => {
      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [[lodging, symptoms], skill] = await Promise.all([
        writtenBand({
          chapters: [
            { lessons: ["Disponibilidade de quartos", "Check-in"], title: "Reserva e hospedagem" },
            { lessons: ["Partes do corpo"], title: "Sintomas e pedidos de ajuda" },
          ],
          courseId: course.id,
        }),
        italianSkill("Hospedar-se em um hotel"),
      ]);

      const goal = await goalWaitingOn({ courseId: course.id, skillIds: [skill.id] });

      vi.mocked(findTeachingChapters).mockResolvedValue(
        taskResult([{ after: 1, chapter: 1, key: skill.id }]),
      );

      await expect(
        courseOutlineWorkflow({
          bands: [{ level: "beginner", skills: [toSkillRef(skill)] }],
          courseId: course.id,
          scope: ITALIAN_SCOPE,
        }),
      ).resolves.toMatchObject({ chapterIds: [], status: "written" });

      expect(generateCourseOutline).not.toHaveBeenCalled();
      expect(streamCourseOutline).not.toHaveBeenCalled();

      expect(vi.mocked(findTeachingChapters).mock.calls[0]?.[0].chapters).toStrictEqual([
        { lessons: ["Disponibilidade de quartos", "Check-in"], title: "Reserva e hospedagem" },
        { lessons: ["Partes do corpo"], title: "Sintomas e pedidos de ajuda" },
      ]);

      const [tags, placements, items] = await Promise.all([
        prisma.chapterSkill.findMany({ select: { chapterId: true }, where: { skillId: skill.id } }),
        prisma.courseChapter.findMany({
          orderBy: { position: "asc" },
          select: { chapterId: true },
          where: { courseId: course.id },
        }),
        lessonItems(goal.id),
      ]);

      expect(tags).toStrictEqual([{ chapterId: lodging?.chapter.id }]);

      expect(placements.map((placement) => placement.chapterId)).toStrictEqual([
        lodging?.chapter.id,
        symptoms?.chapter.id,
      ]);

      expect(items.map((item) => item.lessonId)).toStrictEqual(
        lodging?.lessons.map((lesson) => lesson.id),
      );
    });

    it("writes a topic's next chapters once for every goal whose skill maps onto it", async () => {
      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [[lodging], ...skills] = await Promise.all([
        writtenBand({
          chapters: [
            {
              lessons: [
                "Datas e hóspedes",
                "Disponibilidade e reserva",
                "Condições da hospedagem",
                "Chegada e check-in",
                "Pedidos durante a estadia",
              ],
              title: "Reserva e hospedagem",
            },
          ],
          courseId: course.id,
        }),
        italianSkill("Hospedar-se em um hotel"),
        italianSkill("Fazer o check-in em um albergue"),
        italianSkill("Ficar em uma pousada"),
      ]);

      const learners = await Promise.all(
        skills.map(async (skill) => ({
          goal: await goalWaitingOn({ courseId: course.id, lessons: 14, skillIds: [skill.id] }),
          skill,
        })),
      );

      vi.mocked(findTeachingChapters).mockImplementation(async (params) => {
        const titles = params.chapters.map((item) => item.title);
        const first = titles.indexOf(lodging?.chapter.title ?? "") + 1;

        const findNext = (taughtIn: readonly number[]) =>
          titles.findIndex(
            (title, index) => title.startsWith("Mais ") && !taughtIn.includes(index + 1),
          ) + 1;

        const answer = ({ key, taughtIn = [] }: (typeof params.skills)[number]) => {
          const found = taughtIn.length === 0 ? first : findNext(taughtIn);
          const chapter = found > 0 ? found : null;
          return { after: chapter ?? taughtIn.at(-1) ?? 0, chapter, key };
        };

        return taskResult(params.skills.map((skill) => answer(skill)));
      });

      vi.mocked(generateCourseOutline).mockImplementation(async (params) =>
        taskResult({
          chapters: (params.extendSkills ?? []).map((skill) =>
            interviewChapter(`Mais ${skill.name} ${skill.chapters.length}`, [skill.key]),
          ),
          uncoveredSkillKeys: [],
        }),
      );

      async function mapOnto({ goal, skill }: (typeof learners)[number]) {
        await courseOutlineWorkflow({
          bands: [{ level: "beginner", skills: [toSkillRef(skill)] }],
          courseId: course.id,
          scope: ITALIAN_SCOPE,
        });

        await askForNextChapters(goal.id);
      }

      for (const learner of learners) {
        // oxlint-disable-next-line no-await-in-loop -- Each goal maps onto the band the goals before it left.
        await mapOnto(learner);
      }

      const band = await readBand(course.id);

      expect(band.map((chapter) => chapter.title)).toStrictEqual([
        "Reserva e hospedagem",
        ...[1, 2].map((count) => `Mais ${skills[0]?.name} ${count}`),
      ]);

      const [items, asks] = await Promise.all([
        Promise.all(learners.map(({ goal }) => lessonItems(goal.id))),
        Promise.all(
          learners.map(({ goal }) =>
            listSkillExtensions({ days: OUTLINE_AHEAD_DAYS, goalId: goal.id }),
          ),
        ),
      ]);

      expect(items.map((goalItems) => goalItems.map((item) => item.lessonId))).toStrictEqual(
        learners.map(() => band.flatMap((chapter) => chapter.lessonIds)),
      );

      expect(asks).toStrictEqual([[], [], []]);
      expect(generateCourseOutline).toHaveBeenCalledTimes(2);
    });

    it("keeps each topic's chapters in order when next chapters of two topics land in the same week", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-10-30T12:00:00Z"));

      onTestFinished(() => {
        vi.useRealTimers();
      });

      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [, lodging, food] = await Promise.all([
        writtenBand({
          chapters: [
            {
              lessons: [
                "Datas e hóspedes",
                "Disponibilidade e reserva",
                "Condições da hospedagem",
                "Chegada e check-in",
                "Pedidos durante a estadia",
              ],
              title: "Reserva e hospedagem",
            },
            {
              lessons: [
                "Mesa e cardápio",
                "Pedir pratos",
                "Restrições alimentares",
                "Bebidas",
                "Pedir a conta",
              ],
              title: "No restaurante",
            },
          ],
          courseId: course.id,
        }),
        italianSkill("Hospedar-se em um hotel"),
        italianSkill("Pedir comida em um restaurante"),
      ]);

      const topics = new Map([
        [lodging.id, "Reserva e hospedagem"],
        [food.id, "No restaurante"],
      ]);

      const goal = await goalWaitingOn({
        courseId: course.id,
        lessons: 14,
        skillIds: [lodging.id, food.id],
      });

      vi.mocked(findTeachingChapters).mockImplementation(async (params) => {
        const answer = ({ key, taughtIn = [] }: (typeof params.skills)[number]) => {
          const topic = topics.get(key) ?? "";

          const chapter =
            params.chapters.findIndex(
              (item, index) => item.title.startsWith(topic) && !taughtIn.includes(index + 1),
            ) + 1 || null;

          return { after: chapter ?? taughtIn.at(-1) ?? 0, chapter, key };
        };

        return taskResult(params.skills.map((skill) => answer(skill)));
      });

      vi.mocked(generateCourseOutline).mockImplementation(async (params) =>
        taskResult({
          chapters: (params.extendSkills ?? []).map((skill) =>
            interviewChapter(`${skill.chapters[0]?.title} ${skill.chapters.length + 1}`, [
              skill.key,
            ]),
          ),
          uncoveredSkillKeys: [],
        }),
      );

      await courseOutlineWorkflow({
        bands: [{ level: "beginner", skills: [toSkillRef(lodging), toSkillRef(food)] }],
        courseId: course.id,
        scope: ITALIAN_SCOPE,
      });

      await askForNextChapters(goal.id);

      const [band, items] = await Promise.all([readBand(course.id), lessonItems(goal.id)]);

      expect(band.map((chapter) => chapter.title)).toStrictEqual(
        [...topics.values()].flatMap((topic) => [
          topic,
          ...[2, 3].map((count) => `${topic} ${count}`),
        ]),
      );

      const queueOf = (skillId: string) =>
        items.filter((item) => item.skillId === skillId).map((item) => item.lessonId);

      const curriculumOf = (skillId: string) =>
        band
          .filter((chapter) => chapter.title.startsWith(topics.get(skillId) ?? ""))
          .flatMap((chapter) => chapter.lessonIds);

      expect([lodging.id, food.id].map((skillId) => queueOf(skillId))).toStrictEqual(
        [lodging.id, food.id].map((skillId) => curriculumOf(skillId)),
      );
    });

    it("offers the band check only chapters with lessons a goal can study", async () => {
      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [[, booking, hostels], skill] = await Promise.all([
        writtenBand({
          chapters: [
            { lessons: ["Disponibilidade de quartos"], title: "Reserva e hospedagem" },
            { lessons: ["Reserva pelo aplicativo"], title: "Reservas pelo aplicativo" },
            { lessons: ["Quartos compartilhados"], title: "Albergues e hostels" },
          ],
          courseId: course.id,
        }),
        italianSkill("Hospedar-se em um hotel"),
      ]);

      await Promise.all([
        prisma.chapter.update({
          data: { tools: [{ essential: true, name: "Aplicativo de reservas" }] },
          where: { id: booking?.chapter.id },
        }),
        prisma.lesson.updateMany({
          data: { setAsideAt: new Date() },
          where: { homeChapterId: hostels?.chapter.id },
        }),
      ]);

      await courseOutlineWorkflow({
        bands: [{ level: "beginner", skills: [toSkillRef(skill)], withToolChapters: false }],
        courseId: course.id,
        scope: ITALIAN_SCOPE,
      });

      expect(
        vi.mocked(findTeachingChapters).mock.calls[0]?.[0].chapters.map((chapter) => chapter.title),
      ).toStrictEqual(["Reserva e hospedagem"]);
    });

    it("queues Main's refresh for the chapters it tags, whether or not Main answers", async () => {
      vi.stubEnv("ZOONK_APP", "api");
      const fetch = vi.fn().mockRejectedValue(new Error("Main offline"));
      vi.stubGlobal("fetch", fetch);

      try {
        const course = await courseFixture({
          language: "pt",
          outlineStatus: "completed",
          targetLanguage: "it",
        });

        const [, skill] = await Promise.all([
          writtenBand({
            chapters: [{ lessons: ["Disponibilidade de quartos"], title: "Reserva e hospedagem" }],
            courseId: course.id,
          }),
          italianSkill("Hospedar-se em um hotel"),
        ]);

        vi.mocked(findTeachingChapters).mockResolvedValue(
          taskResult([{ after: 1, chapter: 1, key: skill.id }]),
        );

        await courseOutlineWorkflow({
          bands: [{ level: "beginner", skills: [toSkillRef(skill)] }],
          courseId: course.id,
          scope: ITALIAN_SCOPE,
        });

        expect(fetch).not.toHaveBeenCalled();

        expect(start).toHaveBeenCalledWith(courseContentNotificationWorkflow, [
          [`course-curriculum:${course.id}`],
        ]);
      } finally {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
      }
    });

    it("writes a chapter only for the skill no chapter teaches, right after the chapter it builds on", async () => {
      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [[lodging], stay, complain] = await Promise.all([
        writtenBand({
          chapters: [
            { lessons: ["Disponibilidade de quartos"], title: "Reserva e hospedagem" },
            { lessons: ["Partes do corpo"], title: "Sintomas e pedidos de ajuda" },
          ],
          courseId: course.id,
        }),
        italianSkill("Hospedar-se em um hotel"),
        italianSkill("Reclamar de um problema no quarto"),
      ]);

      vi.mocked(findTeachingChapters).mockResolvedValue(
        taskResult([
          { after: 1, chapter: 1, key: stay.id },
          { after: 1, chapter: null, key: complain.id },
        ]),
      );

      vi.mocked(generateCourseOutline).mockResolvedValue(
        taskResult({
          chapters: [interviewChapter("Problemas na hospedagem", [complain.id])],
          uncoveredSkillKeys: [],
        }),
      );

      await courseOutlineWorkflow({
        bands: [{ level: "beginner", skills: [toSkillRef(stay), toSkillRef(complain)] }],
        courseId: course.id,
        scope: ITALIAN_SCOPE,
      });

      const params = vi.mocked(generateCourseOutline).mock.calls[0]?.[0];

      expect(params?.requiredSkills?.map((skill) => skill.key)).toStrictEqual([complain.id]);
      expect(params?.taughtElsewhere).toContain(stay.name);

      const [placements, tags] = await Promise.all([
        prisma.courseChapter.findMany({
          include: { chapter: { select: { title: true } } },
          orderBy: { position: "asc" },
          where: { courseId: course.id },
        }),
        prisma.chapterSkill.findMany({ select: { chapterId: true }, where: { skillId: stay.id } }),
      ]);

      expect(placements.map((placement) => placement.chapter.title)).toStrictEqual([
        "Reserva e hospedagem",
        "Problemas na hospedagem",
        "Sintomas e pedidos de ajuda",
      ]);

      expect(tags).toStrictEqual([{ chapterId: lodging?.chapter.id }]);
    });

    it("keeps the band's first chapter first when a new skill's chapter would come before every chapter", async () => {
      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [, greet] = await Promise.all([
        writtenBand({
          chapters: [{ lessons: ["Disponibilidade de quartos"], title: "Reserva e hospedagem" }],
          courseId: course.id,
        }),
        italianSkill("Cumprimentar e se apresentar"),
      ]);

      vi.mocked(findTeachingChapters).mockResolvedValue(
        taskResult([{ after: 0, chapter: null, key: greet.id }]),
      );

      vi.mocked(generateCourseOutline).mockResolvedValue(
        taskResult({
          chapters: [interviewChapter("Cumprimentos", [greet.id])],
          uncoveredSkillKeys: [],
        }),
      );

      await courseOutlineWorkflow({
        bands: [{ level: "beginner", skills: [toSkillRef(greet)] }],
        courseId: course.id,
        scope: ITALIAN_SCOPE,
      });

      const placements = await prisma.courseChapter.findMany({
        include: { chapter: { select: { title: true } } },
        orderBy: { position: "asc" },
        where: { courseId: course.id },
      });

      expect(placements.map((placement) => placement.chapter.title)).toStrictEqual([
        "Reserva e hospedagem",
        "Cumprimentos",
      ]);
    });

    it("keeps a saved chapter after its anchor when another chapter of the band fails to save", async () => {
      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [, complain, checkout] = await Promise.all([
        writtenBand({
          chapters: [
            { lessons: ["Disponibilidade de quartos"], title: "Reserva e hospedagem" },
            { lessons: ["Partes do corpo"], title: "Sintomas e pedidos de ajuda" },
          ],
          courseId: course.id,
        }),
        italianSkill("Reclamar de um problema no quarto"),
        italianSkill("Fazer o check-out"),
      ]);

      vi.mocked(findTeachingChapters).mockResolvedValue(
        taskResult([
          { after: 1, chapter: null, key: complain.id },
          { after: 1, chapter: null, key: checkout.id },
        ]),
      );

      vi.mocked(generateCourseOutline).mockResolvedValue(
        taskResult({
          chapters: [
            interviewChapter("Problemas na hospedagem", [complain.id]),
            interviewChapter("Saída da hospedagem", [checkout.id]),
          ],
          uncoveredSkillKeys: [],
        }),
      );

      vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) => {
        if (subjects.some((subject) => subject.item.title === "Saída da hospedagem")) {
          throw new Error("The search terms provider is down");
        }

        return taskResult({
          subjects: subjects.map(() => ({ terms: [`zq${crypto.randomUUID().slice(0, 8)}`] })),
        }) as never;
      });

      await expect(
        courseOutlineWorkflow({
          bands: [{ level: "beginner", skills: [toSkillRef(complain), toSkillRef(checkout)] }],
          courseId: course.id,
          scope: ITALIAN_SCOPE,
        }),
      ).rejects.toThrow();

      const placements = await prisma.courseChapter.findMany({
        include: { chapter: { select: { title: true } } },
        orderBy: { position: "asc" },
        where: { courseId: course.id },
      });

      expect(placements.map((placement) => placement.chapter.title)).toStrictEqual([
        "Reserva e hospedagem",
        "Problemas na hospedagem",
        "Sintomas e pedidos de ajuda",
      ]);
    });

    it("keeps the chapter streamed for a waiting learner in its written order when one before it fails to save", async () => {
      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [, complain, waited, checkout] = await Promise.all([
        writtenBand({
          chapters: [
            { lessons: ["Disponibilidade de quartos"], title: "Reserva e hospedagem" },
            { lessons: ["Partes do corpo"], title: "Sintomas e pedidos de ajuda" },
          ],
          courseId: course.id,
        }),
        italianSkill("Reclamar de um problema no quarto"),
        italianSkill("Pedir serviços durante a estadia"),
        italianSkill("Fazer o check-out"),
      ]);

      const skills = [complain, waited, checkout];

      vi.mocked(findTeachingChapters).mockResolvedValue(
        taskResult(skills.map((skill) => ({ after: 1, chapter: null, key: skill.id }))),
      );

      vi.mocked(streamCourseOutline).mockImplementation(
        replayStreamedOutline({
          chapters: [
            interviewChapter("Problemas na hospedagem", [complain.id]),
            interviewChapter("Serviços da hospedagem", [waited.id]),
            interviewChapter("Saída da hospedagem", [checkout.id]),
          ],
        }) as never,
      );

      vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) => {
        if (subjects.some((subject) => subject.item.title === "Problemas na hospedagem")) {
          throw new Error("The search terms provider is down");
        }

        return taskResult({
          subjects: subjects.map(() => ({ terms: [`zq${crypto.randomUUID().slice(0, 8)}`] })),
        }) as never;
      });

      await expect(
        courseOutlineWorkflow({
          bands: [{ level: "beginner", skills: skills.map((skill) => toSkillRef(skill)) }],
          courseId: course.id,
          scope: ITALIAN_SCOPE,
          waitedSkillId: waited.id,
        }),
      ).rejects.toThrow();

      const placements = await prisma.courseChapter.findMany({
        include: { chapter: { select: { title: true } } },
        orderBy: { position: "asc" },
        where: { courseId: course.id },
      });

      expect(placements.map((placement) => placement.chapter.title)).toStrictEqual([
        "Reserva e hospedagem",
        "Serviços da hospedagem",
        "Saída da hospedagem",
        "Sintomas e pedidos de ajuda",
      ]);
    });

    it("teaches an exam's skill through the chapter on a part of it, writing no chapter", async () => {
      const course = await courseFixture({ language: "pt", outlineStatus: "completed" });

      const [[ratios], skill] = await Promise.all([
        writtenBand({
          chapters: [{ lessons: ["Porcentagem", "Juros simples"], title: "Razões e proporções" }],
          courseId: course.id,
        }),
        italianSkill("Resolver problemas de matemática financeira"),
      ]);

      vi.mocked(findTeachingChapters).mockResolvedValue(
        taskResult([{ after: 1, chapter: 1, key: skill.id }]),
      );

      await expect(
        courseOutlineWorkflow({
          bands: [{ level: "beginner", skills: [{ ...toSkillRef(skill), area: "Matemática" }] }],
          courseId: course.id,
          scope: ENEM_SCOPE,
        }),
      ).resolves.toMatchObject({ chapterIds: [], status: "written" });

      expect(vi.mocked(findTeachingChapters).mock.calls[0]?.[0].exam).toBe(true);
      expect(generateCourseOutline).not.toHaveBeenCalled();

      const tags = await prisma.chapterSkill.findMany({
        select: { chapterId: true },
        where: { skillId: skill.id },
      });

      expect(tags).toStrictEqual([{ chapterId: ratios?.chapter.id }]);
    });

    it("writes an exam's skill its own chapter when the one that teaches it holds another of the exam's subjects", async () => {
      const course = await courseFixture({ language: "pt", outlineStatus: "completed" });

      const [[news], skill, reading] = await Promise.all([
        writtenBand({
          chapters: [
            {
              lessons: ["Gráficos em notícias", "Porcentagens em manchetes"],
              title: "Dados na imprensa",
            },
          ],
          courseId: course.id,
        }),
        italianSkill("Interpretar gráficos e tabelas"),
        italianSkill("Ler textos jornalísticos"),
      ]);

      await lessonSkillFixture({ lessonId: news?.lessons[0]?.id ?? "", skillId: reading.id });

      vi.mocked(findTeachingChapters).mockResolvedValue(
        taskResult([{ after: 1, chapter: 1, key: skill.id }]),
      );

      await courseOutlineWorkflow({
        bands: [{ level: "beginner", skills: [{ ...toSkillRef(skill), area: "Matemática" }] }],
        courseId: course.id,
        scope: ENEM_SCOPE,
        skillAreas: { [reading.id]: "Linguagens", [skill.id]: "Matemática" },
      });

      const tags = await prisma.chapterSkill.findMany({
        select: { chapterId: true },
        where: { skillId: skill.id },
      });

      expect(tags.map((tag) => tag.chapterId)).not.toContain(news?.chapter.id);
      expect(generateCourseOutline).toHaveBeenCalledOnce();
    });

    it("gives a guest who waited on another's run the chapter it wrote, instead of a second copy", async () => {
      const course = await courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "it",
        title: "Italiano",
      });

      const [, phone, call] = await Promise.all([
        writtenBand({
          chapters: [{ lessons: ["Cumprimentos"], title: "Primeiros contatos" }],
          courseId: course.id,
        }),
        italianSkill("Resolver assuntos simples por telefone"),
        italianSkill("Fazer ligações breves"),
      ]);

      const [phoneGoal, callGoal] = await Promise.all([
        goalWaitingOn({ courseId: course.id, skillIds: [phone.id] }),
        goalWaitingOn({ courseId: course.id, skillIds: [call.id] }),
      ]);

      const written = "Ligações do dia a dia";
      const loserDone = Promise.withResolvers<null>();

      vi.mocked(findTeachingChapters)
        .mockImplementationOnce(async (params) => {
          await loserDone.promise;
          return teachNothing(params);
        })
        .mockImplementation(async (params) => {
          const chapter = params.chapters.findIndex((item) => item.title === written) + 1;

          return taskResult(
            params.skills.map((skill) => ({ after: chapter, chapter, key: skill.key })),
          );
        });

      vi.mocked(generateCourseOutline).mockImplementation(async (params) =>
        taskResult({
          chapters: [
            interviewChapter(
              written,
              (params.requiredSkills ?? []).map((skill) => skill.key),
            ),
          ],
          uncoveredSkillKeys: [],
        }),
      );

      const inputs = [phone, call].map((skill) => ({
        bands: [{ level: "beginner" as const, skills: [toSkillRef(skill)] }],
        courseId: course.id,
        scope: ITALIAN_SCOPE,
      }));

      vi.mocked(getRun).mockReturnValue({
        exists: Promise.resolve(true),
        status: Promise.resolve("running"),
      } as unknown as ReturnType<typeof getRun>);

      const metadata = getWorkflowMetadata();

      vi.mocked(getWorkflowMetadata)
        .mockReturnValueOnce({ ...metadata, workflowRunId: "phone-outline" })
        .mockReturnValueOnce({ ...metadata, workflowRunId: "call-outline" });

      const runs = inputs.map((input) => courseOutlineWorkflow(input));

      await expect(Promise.race(runs)).resolves.toStrictEqual({
        nextRunId: "started-run",
        status: "busy",
      });

      loserDone.resolve(null);
      await Promise.all(runs);

      const [nextTurn] = getStartMock().mock.calls.flatMap(([workflow, args]) =>
        workflow === courseOutlineWorkflow
          ? (args as Parameters<typeof courseOutlineWorkflow>)
          : [],
      );

      if (!nextTurn) {
        throw new Error("The run that waited didn't take another turn.");
      }

      await courseOutlineWorkflow(nextTurn);

      const placements = await prisma.courseChapter.findMany({
        include: { chapter: { select: { id: true, title: true } } },
        orderBy: { position: "asc" },
        where: { courseId: course.id },
      });

      expect(placements.map((placement) => placement.chapter.title)).toStrictEqual([
        "Primeiros contatos",
        written,
      ]);

      expect(generateCourseOutline).toHaveBeenCalledOnce();

      const chapter = placements[1]?.chapter.id;

      const [tags, phoneItems, callItems] = await Promise.all([
        prisma.chapterSkill.findMany({ select: { skillId: true }, where: { chapterId: chapter } }),
        lessonItems(phoneGoal.id),
        lessonItems(callGoal.id),
      ]);

      expect(tags.map((tag) => tag.skillId).toSorted()).toStrictEqual(
        [phone.id, call.id].toSorted(),
      );

      expect(phoneItems.every((item) => item.lessonId !== null)).toBe(true);

      expect(callItems.map((item) => item.lessonId)).toStrictEqual(
        phoneItems.map((item) => item.lessonId),
      );
    });
  });

  it("writes a new band's outline, turns the goal's stand-ins into lessons and starts the course's background work", async () => {
    const [{ bandSkills, goal }, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    const result = await courseOutlineWorkflow({
      bands: [{ level: "overview", skills: bandSkills }],
      courseId: course.id,
      scope,
    });

    expect(result).toMatchObject({ bandsWritten: 1, status: "written" });

    expect(result.status === "written" && result.chapterIds).toHaveLength(
      recordedOutline.chapters.length,
    );

    const [storedCourse, placements, items] = await Promise.all([
      prisma.course.findUniqueOrThrow({ where: { id: course.id } }),
      prisma.courseChapter.findMany({
        orderBy: { position: "asc" },
        where: { courseId: course.id },
      }),
      lessonItems(goal.id),
    ]);

    expect(storedCourse).toMatchObject({ isPublished: true, outlineStatus: "completed" });

    expect(placements.map((placement) => placement.position)).toStrictEqual(
      recordedOutline.chapters.map((_, index) => index),
    );

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.lessonId !== null)).toBe(true);

    expect(vi.mocked(start).mock.calls).toStrictEqual([
      [courseIconWorkflow, [{ analytics: undefined, courseId: course.id }]],
      [
        courseDetailsWorkflow,
        [{ analytics: undefined, courseId: course.id }],
        { hook: { token: `course-details:${course.id}` } },
      ],
    ]);
  });

  it.each([false, true])(
    "follows an opened day after an outline started by its lessons ask (streamed: %s)",
    async (streamed) => {
      const [{ bandSkills, goal }, course] = await Promise.all([
        waitingGoal(),
        courseFixture({ outlineStatus: "pending", title: "Immunology" }),
      ]);

      await prisma.goal.update({
        data: { primaryCourseId: course.id, timezone: "UTC" },
        where: { id: goal.id },
      });

      const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

      const day = await studySessionFixture({
        goalId: goal.id,
        planVersion: plan.version,
        plannedMinutes: 0,
        userId: goal.userId,
      });

      const askedAt = await askForLessons({ goalId: goal.id });

      await endLessonsAsk({
        askedAt: askedAt ?? 0,
        goalId: goal.id,
        startedCourseIds: [course.id],
      });

      await courseOutlineWorkflow({
        bands: [{ level: "overview", skills: bandSkills }],
        courseId: course.id,
        scope,
        waitedSkillId: streamed ? bandSkills[0]?.id : undefined,
      });

      const [saved, items, ended] = await Promise.all([
        prisma.studySession.findUniqueOrThrow({ include: { blocks: true }, where: { id: day.id } }),
        lessonItems(goal.id),
        prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      ]);

      const written = new Set(items.flatMap((item) => item.lessonId ?? []));

      expect(saved.blocks.some((block) => block.lessonId && written.has(block.lessonId))).toBe(
        true,
      );

      expect(saved.plannedMinutes).toBeGreaterThan(0);
      expect(ended.lessonsAskedAt).toBeNull();
    },
  );

  it("an opened day shows the early chapter's lessons or keeps waiting while the band is written", async () => {
    const [{ bandSkills }, course, user] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
      userFixture(),
    ]);

    const waited = bandSkills[0];

    // A day whose only unwritten skill is the one the outline streams early.
    const goal = await goalFixture({
      details: { answered: ["purpose", "level", "targetDate", "buddy", "placement", "schedule"] },
      primaryCourseId: course.id,
      timezone: "UTC",
      userId: user.id,
    });

    await prisma.plan.create({
      data: { goalId: goal.id, settings: { startDate: new Date().toISOString().slice(0, 10) } },
    });

    await createGoalPlan({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Vaccines" }],
        skills: [
          {
            area: "Vaccines",
            courseIds: [course.id],
            lessons: 2,
            name: waited?.name ?? "",
            phase: 0,
            skillId: waited?.id ?? "",
            weight: null,
          },
        ],
      },
    });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

    const day = await studySessionFixture({
      goalId: goal.id,
      planVersion: plan.version,
      plannedMinutes: 0,
      userId: goal.userId,
    });

    const replay = replayStreamedOutline(recordedOutline);
    const atEarlySave: { outlines?: unknown; planToday?: number; shown?: number } = {};

    vi.mocked(streamCourseOutline).mockImplementation((async (
      params: Parameters<typeof replay>[0],
    ) =>
      replay({
        ...params,
        saveEarlyChapter: async (found) => {
          const saved = await params.saveEarlyChapter(found);

          const [items, blocks, outlines] = await Promise.all([
            prisma.planItem.findMany({
              where: {
                lessonId: { not: null },
                plan: { goalId: goal.id },
                scheduledFor: { lte: day.localDate },
              },
            }),
            prisma.studySessionBlock.findMany({ where: { sessionId: day.id } }),
            getDayOutlines({
              goal: { id: goal.id, primaryCourseId: course.id },
              localDate: day.localDate,
            }),
          ]);

          const planned = new Set(items.map((item) => item.lessonId));

          atEarlySave.planToday = planned.size;
          atEarlySave.shown = blocks.filter((block) => planned.has(block.lessonId)).length;
          atEarlySave.outlines = outlines;

          return saved;
        },
      })) as never);

    await courseOutlineWorkflow({
      analytics: { distinctId: user.id, goalId: goal.id, platform: "web" },
      bands: [{ level: "overview", skills: bandSkills }],
      courseId: course.id,
      scope,
      waitedSkillId: waited?.id,
    });

    const endBlocks = await prisma.studySessionBlock.count({
      where: { lessonId: { not: null }, sessionId: day.id },
    });

    // The band's end follows the day, but a Today that read "nothing coming" already stopped polling.
    expect(endBlocks).toBeGreaterThan(0);
    expect(atEarlySave.planToday).toBeGreaterThan(0);

    const waiting = atEarlySave.outlines === "awaiting";

    expect({ outlines: atEarlySave.outlines, shown: atEarlySave.shown }).toMatchObject({
      shown: waiting ? atEarlySave.shown : atEarlySave.planToday,
    });
  });

  it("stops waiting on today's lessons once the ask's outline is done, even when it left some unwritten", async () => {
    const [{ bandSkills, goal }, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    await prisma.goal.update({
      data: { primaryCourseId: course.id, timezone: "UTC" },
      where: { id: goal.id },
    });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

    await studySessionFixture({
      goalId: goal.id,
      planVersion: plan.version,
      plannedMinutes: 0,
      userId: goal.userId,
    });

    // The learner's preparation starts this course's outline and leaves the ask for it to end.
    const askedAt = await askForLessons({ goalId: goal.id });
    await endLessonsAsk({ askedAt: askedAt ?? 0, goalId: goal.id, startedCourseIds: [course.id] });

    // The model leaves some of the band's skills uncovered (normalizeCourseOutline's uncoveredSkillKeys).
    outlineOneChapter();

    await courseOutlineWorkflow({
      bands: [{ level: "overview", skills: bandSkills }],
      courseId: course.id,
      scope,
    });

    const localDate = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);

    const [stored, standIns, outlines, ended] = await Promise.all([
      prisma.course.findUniqueOrThrow({ where: { id: course.id } }),
      listDayStandIns({ goalId: goal.id, localDate }),
      getDayOutlines({ goal: { id: goal.id, primaryCourseId: course.id }, localDate }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ]);

    // Nothing is writing, yet today still holds a stand-in the outline left.
    expect(stored.outlineStatus).toBe("completed");
    expect(standIns.length).toBeGreaterThan(0);

    // Today asks the learner to request them instead of saying they're on the way.
    expect({ lessonsAskedAt: ended.lessonsAskedAt, outlines }).toStrictEqual({
      lessonsAskedAt: null,
      outlines: "idle",
    });
  });

  it("keeps a band written when a waiting goal can't take its lessons, and says which", async () => {
    const [busy, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    const other = await planWaitingGoal(busy.idsByKey);
    const readyBeforeRetry: boolean[] = [];

    vi.mocked(sleep).mockImplementationOnce(async () => {
      const items = await lessonItems(other.id);
      readyBeforeRetry.push(items.length > 0 && items.every((item) => item.lessonId !== null));
    });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: busy.goal.id } });
    const error = vi.spyOn(logger, "logError");
    const stop = new AbortController();
    const marking = markPlanUntil({ planId: plan.id, signal: stop.signal });

    const writing = courseOutlineWorkflow({
      analytics: { distinctId: busy.goal.userId, goalId: busy.goal.id, platform: "web" },
      bands: [{ level: "overview", skills: busy.bandSkills }],
      courseId: course.id,
      scope,
    });

    try {
      await Promise.allSettled([writing.finally(() => stop.abort()), marking]);

      await expect(marking).resolves.toBeGreaterThan(1);
      await expect(writing).resolves.toMatchObject({ status: "written" });
      expect(readyBeforeRetry).toStrictEqual([true]);

      expect(error).toHaveBeenCalledWith(
        "[courseOutlineWorkflow] Goals waiting on a band couldn't take its lessons:",
        expect.objectContaining({ courseId: course.id, goalIds: [busy.goal.id] }),
      );
    } finally {
      error.mockRestore();
    }

    const [storedCourse, busyItems, otherItems] = await Promise.all([
      prisma.course.findUniqueOrThrow({ where: { id: course.id } }),
      lessonItems(busy.goal.id),
      lessonItems(other.id),
    ]);

    expect(storedCourse.outlineStatus).toBe("completed");
    expect(otherItems.every((item) => item.lessonId !== null)).toBe(true);
    expect(busyItems.some((item) => item.lessonId === null)).toBe(true);

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: busy.goal.userId,
        name: "Generation Failed",
        properties: { content_kind: "course", model: null, task: "waiting-goals-replan" },
      }),
    );
  });

  it("writes waited bands at priority, upcoming bands at standard, and later bands at flex", async () => {
    outlineOneChapter();

    const [{ bandSkills }, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    const half = Math.ceil(bandSkills.length / 2);

    await courseOutlineWorkflow({
      bands: [
        { level: "overview", skills: bandSkills.slice(0, half) },
        { level: "beginner", skills: bandSkills.slice(half) },
      ],
      courseId: course.id,
      scope,
      waitedSkillId: bandSkills[0]?.id,
    });

    expect(
      vi
        .mocked(streamCourseOutline)
        .mock.calls.map(([params]) => [params.level, params.serviceTier]),
    ).toStrictEqual([["overview", "priority"]]);

    expect(
      vi
        .mocked(generateCourseOutline)
        .mock.calls.map(([params]) => [params.level, params.serviceTier]),
    ).toStrictEqual([["beginner", undefined]]);

    const later = await courseFixture({ outlineStatus: "pending", title: "Immunology" });
    vi.mocked(generateCourseOutline).mockClear();

    await courseOutlineWorkflow({
      background: true,
      bands: [{ level: "beginner", skills: bandSkills.slice(half) }],
      courseId: later.id,
      scope,
    });

    expect(
      vi.mocked(generateCourseOutline).mock.calls.map(([params]) => params.serviceTier),
    ).toStrictEqual(["flex"]);
  });

  it("writes a course's bands at once, so a later band doesn't wait for the first one to land", async () => {
    const [{ bandSkills }, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    const half = Math.ceil(bandSkills.length / 2);

    const secondStarted = new Promise<boolean>((resolve) => {
      vi.mocked(generateCourseOutline).mockImplementation(async (params) => {
        resolve(params.level === "beginner");
        return taskResult(recordedOutline);
      });

      const timeout = setTimeout(() => resolve(false), 5000);
      onTestFinished(() => clearTimeout(timeout));
    });

    vi.mocked(streamCourseOutline).mockImplementationOnce((async (params: never) => {
      await expect(secondStarted).resolves.toBe(true);

      return replayStreamedOutline(recordedOutline)(params);
    }) as never);

    await expect(
      courseOutlineWorkflow({
        bands: [
          { level: "overview", skills: bandSkills.slice(0, half) },
          { level: "beginner", skills: bandSkills.slice(half) },
        ],
        courseId: course.id,
        scope,
        waitedSkillId: bandSkills[0]?.id,
      }),
    ).resolves.toMatchObject({ status: "written" });
  });

  it("writes a waited exam band at priority and its upcoming band at standard", async () => {
    outlineOneChapter();

    const [{ bandSkills }, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    const examScope = {
      ...scope,
      exams: [{ name: "ENEM", style: "Interdisciplinary five-option items." }],
    };

    const half = Math.ceil(bandSkills.length / 2);

    await courseOutlineWorkflow({
      bands: [
        { level: "overview", skills: bandSkills.slice(0, half) },
        { level: "beginner", skills: bandSkills.slice(half) },
      ],
      courseId: course.id,
      scope: examScope,
      waitedSkillId: bandSkills[0]?.id,
    });

    expect(vi.mocked(streamCourseOutline).mock.calls[0]?.[0].serviceTier).toBe("priority");
    expect(vi.mocked(generateCourseOutline).mock.calls[0]?.[0].serviceTier).toBeUndefined();
  });

  it("saves the first chapter of a band a learner waits on while the rest is written, and re-plans the learner from it", async () => {
    const [{ bandSkills, goal }, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    const replay = replayStreamedOutline(recordedOutline);
    const whileWriting: { placements: number; plannedLessons: number }[] = [];

    vi.mocked(streamCourseOutline).mockImplementation((async (
      params: Parameters<typeof replay>[0],
    ) => {
      const result = await replay(params);

      const [placements, items] = await Promise.all([
        prisma.courseChapter.count({ where: { courseId: course.id } }),
        lessonItems(goal.id),
      ]);

      whileWriting.push({
        placements,
        plannedLessons: items.filter((item) => item.lessonId !== null).length,
      });

      return result;
    }) as never);

    const result = await courseOutlineWorkflow({
      bands: [{ level: "overview", skills: bandSkills }],
      courseId: course.id,
      scope,
      waitedSkillId: bandSkills[0]?.id,
    });

    expect(whileWriting).toStrictEqual([{ placements: 1, plannedLessons: expect.any(Number) }]);
    expect(whileWriting[0]?.plannedLessons).toBeGreaterThan(0);

    const [placements, items] = await Promise.all([
      prisma.courseChapter.findMany({
        orderBy: { position: "asc" },
        where: { courseId: course.id },
      }),
      lessonItems(goal.id),
    ]);

    expect(placements.map((placement) => placement.position)).toStrictEqual(
      recordedOutline.chapters.map((_, index) => index),
    );

    expect(result.status === "written" && result.chapterIds).toStrictEqual(
      placements.map((placement) => placement.chapterId),
    );

    expect(items.every((item) => item.lessonId !== null)).toBe(true);
  });

  it("streams a band that exists when a learner waits on it, saving its first new chapter after the band's chapters", async () => {
    const [{ bandSkills }, course, existing] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "completed", title: "Immunology" }),
      libraryChapterFixture({ level: "overview" }),
    ]);

    await Promise.all([
      courseChapterFixture({
        chapterId: existing.id,
        courseId: course.id,
        level: "overview",
        position: 0,
      }),
      addLesson(existing.id),
    ]);

    const result = await courseOutlineWorkflow({
      bands: [{ level: "overview", skills: bandSkills }],
      courseId: course.id,
      scope,
      waitedSkillId: bandSkills[0]?.id,
    });

    const placements = await prisma.courseChapter.findMany({
      orderBy: { position: "asc" },
      where: { courseId: course.id },
    });

    expect(streamCourseOutline).toHaveBeenCalledOnce();
    expect(placements[0]?.chapterId).toBe(existing.id);

    expect(placements.map((placement) => placement.position)).toStrictEqual(
      placements.map((_, index) => index),
    );

    expect(result.status === "written" && result.chapterIds).toStrictEqual(
      placements.slice(1).map((placement) => placement.chapterId),
    );
  });

  describe(writeOutlineBandStep, () => {
    it("queues the early chapter's invalidation without depending on Main's availability", async () => {
      vi.stubEnv("ZOONK_APP", "api");
      const fetch = vi.fn().mockRejectedValue(new Error("Main offline"));
      vi.stubGlobal("fetch", fetch);

      try {
        const { band, course } = await writeAfterEarlyAttempt("failed");

        expect(band.early?.chapterId).toBeTruthy();
        expect(streamCourseOutline).toHaveBeenCalledOnce();
        expect(fetch).not.toHaveBeenCalled();

        expect(start).toHaveBeenCalledWith(courseContentNotificationWorkflow, [
          [`course-curriculum:${course.id}`, `library-chapter:${band.early?.chapterId}`],
        ]);
      } finally {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
      }
    });

    it("keeps the first chapter an earlier attempt finished, and writes the rest of the band after it", async () => {
      const { band, first } = await writeAfterEarlyAttempt("completed");

      expect(streamCourseOutline).not.toHaveBeenCalled();
      expect(vi.mocked(generateCourseOutline).mock.calls[0]?.[0].serviceTier).toBe("priority");
      expect(band.early).toStrictEqual({ chapterId: first.id, goalIds: [], position: 0 });
      expect(band.chapters).toStrictEqual(recordedOutline.chapters.slice(1));
    });

    it("takes out a first chapter an earlier attempt didn't finish, and streams the band again", async () => {
      const { band, course, first } = await writeAfterEarlyAttempt("failed");

      expect(streamCourseOutline).toHaveBeenCalledOnce();
      expect(band.early?.chapterId).not.toBe(first.id);

      await expect(
        prisma.courseChapter.findMany({
          select: { chapterId: true },
          where: { courseId: course.id },
        }),
      ).resolves.toStrictEqual([{ chapterId: band.early?.chapterId }]);
    });
  });

  it("ends the learner's topic ask when its run ends, written or failed, and keeps it while the course is busy", async () => {
    const [{ bandSkills, goal }, course, failing] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineRunId: "other-run", outlineStatus: "running", title: "Immunology" }),
      courseFixture({ outlineStatus: "pending", title: "Virology" }),
    ]);

    const skillId = bandSkills[0]?.id ?? "";
    const askedAt = new Date();
    const ask = { askedAt: askedAt.getTime(), goalId: goal.id, skillId };
    const askRows = () => prisma.skillOutlineAsk.count({ where: { goalId: goal.id } });
    const bands = [{ level: "overview" as const, skills: bandSkills }];

    await prisma.skillOutlineAsk.create({ data: { askedAt, goalId: goal.id, skillId } });

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as never);

    await expect(
      courseOutlineWorkflow({ ask, bands, courseId: course.id, scope }),
    ).resolves.toMatchObject({ nextRunId: "started-run", status: "busy" });

    await expect(askRows()).resolves.toBe(1);

    // The next turn owns the ask even when this turn fails after handing it on.
    workflowWriteMock.mockImplementation(async (chunk: unknown) => {
      if (String(chunk).includes("joinCourseOutline")) {
        throw new Error("Stream closed");
      }

      return null;
    });

    await expect(courseOutlineWorkflow({ ask, bands, courseId: course.id, scope })).rejects.toThrow(
      "Stream closed",
    );

    workflowWriteMock.mockResolvedValue(null);

    await expect(askRows()).resolves.toBe(1);

    await prisma.course.update({ data: { outlineStatus: "completed" }, where: { id: course.id } });

    await expect(
      courseOutlineWorkflow({ ask, attempt: 1, bands, courseId: course.id, scope }),
    ).resolves.toMatchObject({ status: "written" });

    await expect(askRows()).resolves.toBe(0);

    await prisma.skillOutlineAsk.create({ data: { askedAt, goalId: goal.id, skillId } });
    vi.mocked(generateCourseOutline).mockRejectedValue(new Error("Provider unavailable"));

    await expect(
      courseOutlineWorkflow({ ask, bands, courseId: failing.id, scope }),
    ).rejects.toThrow("Provider unavailable");

    await expect(askRows()).resolves.toBe(0);
  });

  it("frees the course for the next goal when a band fails, and counts the failure for the learner", async () => {
    const [{ bandSkills, goal }, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    vi.mocked(generateCourseOutline).mockRejectedValue(new Error("Provider unavailable"));

    await expect(
      courseOutlineWorkflow({
        analytics: { distinctId: goal.userId, goalId: goal.id, platform: "web" },
        bands: [{ level: "overview", skills: bandSkills }],
        courseId: course.id,
        scope,
      }),
    ).rejects.toThrow("Provider unavailable");

    await expect(
      prisma.course.findUniqueOrThrow({ where: { id: course.id } }),
    ).resolves.toMatchObject({ outlineRunId: "test-run-id", outlineStatus: "failed" });

    expect(trackServerEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        distinctId: goal.userId,
        name: "Generation Failed",
        properties: { content_kind: "course", model: null, task: "course-outline" },
        shared: expect.objectContaining({ platform: "web" }),
      }),
    );

    const items = await lessonItems(goal.id);

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.lessonId === null)).toBe(true);

    expect(start).not.toHaveBeenCalledWith(
      courseDetailsWorkflow,
      expect.anything(),
      expect.anything(),
    );
  });

  it("gives a private course no details or other bands", async () => {
    const [{ bandSkills }, owner] = await Promise.all([waitingGoal(), userFixture()]);

    const course = await courseFixture({
      outlineStatus: "pending",
      title: "Immunology",
      userId: owner.id,
      visibility: "private",
    });

    await expect(
      courseOutlineWorkflow({
        bands: [{ level: "overview", skills: bandSkills }],
        courseId: course.id,
        scope: { ...scope, ownerId: owner.id },
      }),
    ).resolves.toMatchObject({ status: "written" });

    expect(start).not.toHaveBeenCalled();
  });

  it("adds only the chapters that teach a later goal's missing skills to a band that exists", async () => {
    const [{ bandSkills }, course, existing] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "completed", title: "Immunology" }),
      libraryChapterFixture({ level: "overview" }),
    ]);

    await Promise.all([
      courseChapterFixture({
        chapterId: existing.id,
        courseId: course.id,
        level: "overview",
        position: 0,
      }),
      addLesson(existing.id),
    ]);

    const [first, ...rest] = recordedOutline.chapters;

    vi.mocked(generateCourseOutline).mockResolvedValue(
      taskResult({
        ...recordedOutline,
        chapters: [...(first ? [{ ...first, skillKeys: [] }] : []), ...rest],
      }),
    );

    await courseOutlineWorkflow({
      bands: [{ level: "overview", skills: bandSkills }],
      courseId: course.id,
      scope,
    });

    const placements = await prisma.courseChapter.findMany({
      orderBy: { position: "asc" },
      where: { courseId: course.id },
    });

    expect(placements.map((placement) => placement.position)).toStrictEqual(
      placements.map((_, index) => index),
    );

    expect(placements).toHaveLength(
      rest.filter((chapter) => chapter.skillKeys.length > 0).length + 1,
    );

    expect(placements[0]?.chapterId).toBe(existing.id);

    expect(vi.mocked(generateCourseOutline).mock.calls[0]?.[0].otherLevelChapters).toStrictEqual([
      existing.title,
    ]);
  });

  it("tells the outline which of the band's skills the course's other chapters already teach", async () => {
    outlineOneChapter();

    const [{ bandSkills }, course, otherSubject, chapter, otherChapter, lesson, otherLesson] =
      await Promise.all([
        waitingGoal(),
        courseFixture({ outlineStatus: "pending", title: "Immunology" }),
        courseFixture({ title: "Veterinary parasitology" }),
        libraryChapterFixture(),
        libraryChapterFixture(),
        libraryLessonFixture(),
        libraryLessonFixture(),
      ]);

    const [elsewhere, inOtherSubject, ...rest] = bandSkills;

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
      courseChapterFixture({ chapterId: otherChapter.id, courseId: otherSubject.id, position: 0 }),
      prisma.chapterLesson.createMany({
        data: [
          { chapterId: chapter.id, lessonId: lesson.id, position: 0 },
          { chapterId: otherChapter.id, lessonId: otherLesson.id, position: 0 },
        ],
      }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: elsewhere?.id ?? "" }),
      lessonSkillFixture({ lessonId: otherLesson.id, skillId: inOtherSubject?.id ?? "" }),
    ]);

    await courseOutlineWorkflow({
      bands: [{ level: "overview", skills: bandSkills }],
      courseId: course.id,
      scope,
    });

    const [call] = vi.mocked(generateCourseOutline).mock.calls;

    expect(call?.[0].taughtElsewhere).toStrictEqual([elsewhere?.name]);

    expect(call?.[0].requiredSkills?.map((skill) => skill.key)).toStrictEqual(
      [inOtherSubject, ...rest].map((skill) => skill?.key),
    );
  });

  it("asks an exam answered on paper for chapters without tools, even for skills a tool chapter teaches", async () => {
    outlineOneChapter();

    const [{ bandSkills }, course, practice, lesson] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "Speech recognition" }),
      libraryChapterFixture({ tools: [{ essential: true, name: "Audio editor (Audacity)" }] }),
      libraryLessonFixture(),
    ]);

    const [withTool] = bandSkills;

    await Promise.all([
      courseChapterFixture({ chapterId: practice.id, courseId: course.id, position: 0 }),
      prisma.chapterLesson.create({
        data: { chapterId: practice.id, lessonId: lesson.id, position: 0 },
      }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: withTool?.id ?? "" }),
    ]);

    await courseOutlineWorkflow({
      bands: [{ level: "overview", skills: bandSkills, withToolChapters: false }],
      courseId: course.id,
      scope,
    });

    const [call] = vi.mocked(generateCourseOutline).mock.calls;

    expect(call?.[0]).toMatchObject({ taughtElsewhere: [], withoutTools: true });
    expect(call?.[0].requiredSkills?.map((skill) => skill.key)).toContain(withTool?.key);
  });

  it("tells an exam's outline the subject each skill sits in, and a shared course's outline none", async () => {
    outlineOneChapter();

    const [{ bandSkills }, examCourse, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineStatus: "pending", title: "ENEM" }),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    const skills = bandSkills.map((skill) => ({ ...skill, area: "Matemática" }));
    const examScope = { ...scope, exams: [{ name: "ENEM", style: "Five-option items." }] };

    await courseOutlineWorkflow({
      bands: [{ level: "overview", skills }],
      courseId: examCourse.id,
      scope: examScope,
    });

    await courseOutlineWorkflow({
      bands: [{ level: "overview", skills }],
      courseId: course.id,
      scope,
    });

    const [exam, shared] = vi
      .mocked(generateCourseOutline)
      .mock.calls.map(([params]) => params.requiredSkills?.map((skill) => skill.area));

    expect(exam).toStrictEqual(skills.map(() => "Matemática"));
    expect(shared).toStrictEqual(skills.map(() => null));
  });

  it("waits while another run saves the course's other bands, then plans against what it saved", async () => {
    const [{ bandSkills }, course, savedChapter] = await Promise.all([
      waitingGoal(),
      courseFixture({ outlineRunId: "bands-run", outlineStatus: "running", title: "Immunology" }),
      libraryChapterFixture({ level: "overview" }),
    ]);

    await addLesson(savedChapter.id);

    vi.mocked(getRun).mockReturnValueOnce({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as never);

    vi.mocked(sleep).mockImplementationOnce(async () => {
      await courseChapterFixture({
        chapterId: savedChapter.id,
        courseId: course.id,
        level: "overview",
        position: 0,
      });

      await prisma.course.update({
        data: { outlineStatus: "completed" },
        where: { id: course.id },
      });
    });

    await expect(
      courseOutlineWorkflow({
        bands: [{ level: "overview", skills: bandSkills }],
        courseId: course.id,
        scope,
      }),
    ).resolves.toMatchObject({ status: "written" });

    const placements = await prisma.courseChapter.findMany({
      orderBy: { position: "asc" },
      where: { courseId: course.id, level: "overview" },
    });

    expect(placements[0]?.chapterId).toBe(savedChapter.id);
    expect(placements.length).toBeGreaterThan(1);

    expect(placements.map((placement) => placement.position)).toStrictEqual(
      placements.map((_, index) => index),
    );

    expect(vi.mocked(generateCourseOutline).mock.calls[0]?.[0].otherLevelChapters).toStrictEqual([
      savedChapter.title,
    ]);
  });

  it("writes a guest's band while leaving its onboarding plan and the course's background work alone", async () => {
    const [{ bandSkills, goal }, course] = await Promise.all([
      waitingGoal({ setupComplete: false }),
      courseFixture({ outlineStatus: "pending", title: "Immunology" }),
    ]);

    await expect(
      courseOutlineWorkflow({
        bands: [{ level: "overview", skills: bandSkills }],
        courseId: course.id,
        forGuest: true,
        scope,
      }),
    ).resolves.toMatchObject({ bandsWritten: 1, status: "written" });

    const items = await lessonItems(goal.id);

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.lessonId === null)).toBe(true);
    expect(start).not.toHaveBeenCalled();
  });

  it("starts a course from before learning v2 over for a guest, and that run writes the course's details again", async () => {
    const [{ bandSkills }, course] = await Promise.all([
      waitingGoal({ setupComplete: false }),
      courseFixture({
        imageUrl: "https://example.com/old-icon.webp",
        isPublished: true,
        outlineStatus: null,
        runId: null,
        title: "Immunology",
      }),
    ]);

    await expect(
      courseOutlineWorkflow({
        bands: [{ level: "overview", skills: bandSkills }],
        courseId: course.id,
        forGuest: true,
        scope,
      }),
    ).resolves.toMatchObject({ bandsWritten: 1, status: "written" });

    await expect(
      prisma.course.findUniqueOrThrow({ where: { id: course.id } }),
    ).resolves.toMatchObject({ description: null, imageUrl: null, outlineStatus: "completed" });

    expect(vi.mocked(start).mock.calls).toStrictEqual([
      [
        courseDetailsWorkflow,
        [{ analytics: undefined, courseId: course.id }],
        { hook: { token: `course-details:${course.id}` } },
      ],
    ]);
  });

  it("writes the details a course from before learning v2 still lacks for a guest whose band needs nothing", async () => {
    const [skill, course, lesson] = await Promise.all([
      skillFixture(),
      courseFixture({ description: null, outlineStatus: "failed", runId: null }),
      libraryLessonFixture(),
    ]);

    const chapter = await libraryChapterFixture();

    await Promise.all([
      prisma.chapterSkill.create({ data: { chapterId: chapter.id, skillId: skill.id } }),
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
      prisma.chapterLesson.create({
        data: { chapterId: chapter.id, lessonId: lesson.id, position: 0 },
      }),
    ]);

    await expect(
      courseOutlineWorkflow({
        bands: [
          {
            level: "overview",
            skills: [{ description: skill.description, id: skill.id, key: "k", name: skill.name }],
          },
        ],
        courseId: course.id,
        forGuest: true,
        scope,
      }),
    ).resolves.toStrictEqual({ bandsWritten: 0, chapterIds: [], status: "written" });

    expect(vi.mocked(start).mock.calls).toStrictEqual([
      [
        courseDetailsWorkflow,
        [{ analytics: undefined, courseId: course.id }],
        { hook: { token: `course-details:${course.id}` } },
      ],
    ]);
  });

  it("leaves a shared course's background work to a learner with an account, even when a guest's band needs nothing", async () => {
    const [skill, course, lesson] = await Promise.all([
      skillFixture(),
      courseFixture(),
      libraryLessonFixture(),
    ]);

    const chapter = await libraryChapterFixture();

    await Promise.all([
      prisma.chapterSkill.create({ data: { chapterId: chapter.id, skillId: skill.id } }),
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
      prisma.chapterLesson.create({
        data: { chapterId: chapter.id, lessonId: lesson.id, position: 0 },
      }),
    ]);

    await expect(
      courseOutlineWorkflow({
        bands: [
          {
            level: "overview",
            skills: [{ description: skill.description, id: skill.id, key: "k", name: skill.name }],
          },
        ],
        courseId: course.id,
        forGuest: true,
        scope,
      }),
    ).resolves.toStrictEqual({ bandsWritten: 0, chapterIds: [], status: "written" });

    expect(generateCourseOutline).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });

  it("retries a chapter whose reuse decisions time out on a busy provider, and the retry saves it once", async () => {
    const token = `zq${crypto.randomUUID().slice(0, 8)}`;

    const [{ bandSkills }, course] = await Promise.all([
      waitingGoal(),
      courseFixture({ title: "Immunology" }),
      skillFixture({ name: `Antigen recognition ${token}` }),
    ]);

    vi.mocked(generateSearchTerms).mockImplementation(
      async ({ subjects }) =>
        taskResult({ subjects: subjects.map(() => ({ terms: [token] })) }) as never,
    );

    vi.mocked(decideLibraryIdentity).mockRejectedValueOnce(
      new EvaluationTimeoutError("typesafe-ai/jev didn't answer within 10000 ms."),
    );

    const [chapter] = recordedOutline.chapters;

    if (!chapter) {
      throw new Error("The recorded outline has no chapter.");
    }

    const save = () =>
      saveOutlineChapterStep({
        chapter,
        courseId: course.id,
        goalSkills: bandSkills,
        level: "overview",
        position: 0,
        provenance: taskResult(recordedOutline).provenance,
        scope,
        workflowRunId: "outline-run",
      });

    await expect(save()).rejects.toBeInstanceOf(EvaluationTimeoutError);

    const { value: saved } = await save();

    const [placements, homeLessons, stored] = await Promise.all([
      prisma.courseChapter.findMany({ where: { courseId: course.id } }),
      prisma.lesson.findMany({ where: { homeChapterId: saved.chapterId } }),
      prisma.chapter.findUniqueOrThrow({ where: { id: saved.chapterId } }),
    ]);

    expect(placements.map((placement) => placement.chapterId)).toStrictEqual([saved.chapterId]);
    expect(homeLessons).toHaveLength(chapter.lessons.length + 1);
    expect(saved.lessonIds.toSorted()).toStrictEqual(homeLessons.map((row) => row.id).toSorted());
    expect(stored.outlineStatus).toBe("completed");
  });

  it("writes nothing when the course already teaches every skill in another band", async () => {
    const [skill, course] = await Promise.all([skillFixture(), courseFixture()]);
    const chapter = await libraryChapterFixture();

    await Promise.all([
      prisma.chapterSkill.create({ data: { chapterId: chapter.id, skillId: skill.id } }),
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
    ]);

    const lesson = await libraryLessonFixture();

    await prisma.chapterLesson.create({
      data: { chapterId: chapter.id, lessonId: lesson.id, position: 0 },
    });

    await expect(
      courseOutlineWorkflow({
        bands: [
          {
            level: "overview",
            skills: [{ description: skill.description, id: skill.id, key: "k", name: skill.name }],
          },
        ],
        courseId: course.id,
        scope,
      }),
    ).resolves.toStrictEqual({ bandsWritten: 0, chapterIds: [], status: "written" });

    expect(generateCourseOutline).not.toHaveBeenCalled();

    expect(start).toHaveBeenCalledWith(
      courseDetailsWorkflow,
      [{ analytics: undefined, courseId: course.id }],
      { hook: { token: `course-details:${course.id}` } },
    );
  });

  it("writes a skill's next chapter right after its last one, under a new title, and swaps its lessons into the plan", async () => {
    const [user, course, skill, existing, later] = await Promise.all([
      userFixture(),
      courseFixture({
        language: "pt",
        outlineStatus: "completed",
        targetLanguage: "en",
        title: "Inglês",
      }),
      skillFixture({ language: "pt", name: `Descrever experiência ${crypto.randomUUID()}` }),
      libraryChapterFixture({
        language: "pt",
        targetLanguage: "en",
        title: "Candidaturas e entrevistas",
      }),
      libraryChapterFixture({ language: "pt", targetLanguage: "en", title: "Vida no trabalho" }),
    ]);

    const written = await Promise.all(
      ["Formação acadêmica", "Tarefas anteriores"].map((title) =>
        libraryLessonFixture({
          estimatedMinutes: 3,
          homeChapterId: existing.id,
          language: "pt",
          targetLanguage: "en",
          title,
        }),
      ),
    );

    await Promise.all([
      courseChapterFixture({ chapterId: existing.id, courseId: course.id, position: 0 }),
      courseChapterFixture({ chapterId: later.id, courseId: course.id, position: 1 }),
      prisma.chapterSkill.create({ data: { chapterId: existing.id, skillId: skill.id } }),
      prisma.chapterLesson.createMany({
        data: written.map((lesson, position) => ({
          chapterId: existing.id,
          lessonId: lesson.id,
          position,
        })),
      }),
    ]);

    const goal = await goalFixture({
      details: { answered: ["reason", "level", "targetDate", "buddy", "placement", "schedule"] },
      kind: "language",
      language: "pt",
      primaryCourseId: course.id,
      targetLanguage: "en",
      userId: user.id,
    });

    await prisma.plan.create({
      data: { goalId: goal.id, settings: { startDate: new Date().toISOString().slice(0, 10) } },
    });

    await createGoalPlan({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Trabalho" }],
        skills: [
          {
            area: "Inglês",
            courseIds: [course.id],
            lessons: 12,
            name: skill.name,
            phase: 0,
            skillId: skill.id,
            weight: null,
          },
        ],
      },
    });

    const ref = { description: skill.description, id: skill.id, key: skill.id, name: skill.name };

    vi.mocked(generateCourseOutline).mockResolvedValue(
      taskResult({
        chapters: [
          interviewChapter("Candidaturas e entrevistas", [ref.key]),
          interviewChapter("Entrevistas com perguntas situacionais", [ref.key]),
          interviewChapter("Negociação de salário", [ref.key]),
          interviewChapter("Vida no Canadá", []),
        ],
        uncoveredSkillKeys: [],
      }),
    );

    await courseOutlineWorkflow({
      bands: [
        {
          extend: [{ afterChapterId: existing.id, lessons: 12, skill: ref }],
          level: "beginner",
          skills: [],
        },
      ],
      courseId: course.id,
      scope: { generalGoal: null, language: "pt", ownerId: null, targetLanguage: "en" },
    });

    expect(vi.mocked(generateCourseOutline).mock.calls[0]?.[0].extendSkills).toStrictEqual([
      {
        area: null,
        chapters: [{ lessons: written.map((lesson) => lesson.title), title: existing.title }],
        description: skill.description,
        key: ref.key,
        lessons: 10,
        name: skill.name,
      },
    ]);

    const placements = await prisma.courseChapter.findMany({
      include: { chapter: { select: { title: true } } },
      orderBy: { position: "asc" },
      where: { courseId: course.id },
    });

    expect(
      placements.map((placement) => [placement.position, placement.chapter.title]),
    ).toStrictEqual([
      [0, "Candidaturas e entrevistas"],
      [1, "Entrevistas com perguntas situacionais"],
      [2, "Vida no trabalho"],
    ]);

    const items = await lessonItems(goal.id);

    const lessons = await prisma.lesson.findMany({
      where: { id: { in: items.flatMap((item) => item.lessonId ?? []) } },
    });

    const titleOf = (lessonId: string | null) => lessons.find((row) => row.id === lessonId)?.title;

    expect(
      items.map((item) => (item.lessonId ? titleOf(item.lessonId) : item.skillId)),
    ).toStrictEqual([
      "Formação acadêmica",
      "Tarefas anteriores",
      "Perguntas situacionais Entrevistas com perguntas situacionais",
      "Resultados de um projeto Entrevistas com perguntas situacionais",
      "Pontos fortes Entrevistas com perguntas situacionais",
      skill.id,
    ]);
  });

  it("writes a skill's next chapter once when a second ask for it, made before the first wrote it, runs after", async () => {
    const [course, skill, existing] = await Promise.all([
      courseFixture({ language: "pt", outlineStatus: "completed", title: "Inglês" }),
      skillFixture({ language: "pt", name: `Descrever experiência ${crypto.randomUUID()}` }),
      libraryChapterFixture({ language: "pt", title: "Candidaturas e entrevistas" }),
    ]);

    const written = await libraryLessonFixture({
      estimatedMinutes: 3,
      homeChapterId: existing.id,
      language: "pt",
      title: "Formação acadêmica",
    });

    await Promise.all([
      courseChapterFixture({ chapterId: existing.id, courseId: course.id, position: 0 }),
      prisma.chapterSkill.create({ data: { chapterId: existing.id, skillId: skill.id } }),
      prisma.chapterLesson.create({
        data: { chapterId: existing.id, lessonId: written.id, position: 0 },
      }),
    ]);

    const ref = { description: skill.description, id: skill.id, key: skill.id, name: skill.name };

    vi.mocked(generateCourseOutline).mockResolvedValue(
      taskResult({
        chapters: [interviewChapter("Entrevistas com perguntas situacionais", [ref.key])],
        uncoveredSkillKeys: [],
      }),
    );

    const ask = {
      bands: [
        {
          extend: [{ afterChapterId: existing.id, lessons: 12, skill: ref }],
          level: "beginner" as const,
          skills: [],
        },
      ],
      courseId: course.id,
      scope: { generalGoal: null, language: "pt", ownerId: null, targetLanguage: "en" },
    };

    await courseOutlineWorkflow(ask);

    await expect(courseOutlineWorkflow(ask)).resolves.toStrictEqual({
      bandsWritten: 0,
      chapterIds: [],
      status: "written",
    });

    expect(generateCourseOutline).toHaveBeenCalledOnce();
  });

  it("writes a level a run lists twice as one band, so its chapters never claim the same place", async () => {
    const [course, extended, missing, existing] = await Promise.all([
      courseFixture({ language: "pt", outlineStatus: "completed", title: "Inglês" }),
      skillFixture({ language: "pt", name: `Descrever experiência ${crypto.randomUUID()}` }),
      skillFixture({ language: "pt", name: `Negociar salário ${crypto.randomUUID()}` }),
      libraryChapterFixture({ language: "pt", title: "Candidaturas e entrevistas" }),
    ]);

    const written = await libraryLessonFixture({
      estimatedMinutes: 3,
      homeChapterId: existing.id,
      language: "pt",
      title: "Formação acadêmica",
    });

    await Promise.all([
      courseChapterFixture({ chapterId: existing.id, courseId: course.id, position: 0 }),
      prisma.chapterSkill.create({ data: { chapterId: existing.id, skillId: extended.id } }),
      prisma.chapterLesson.create({
        data: { chapterId: existing.id, lessonId: written.id, position: 0 },
      }),
      lessonSkillFixture({ lessonId: written.id, skillId: extended.id }),
    ]);

    const toRef = (skill: typeof extended) => ({
      description: skill.description,
      id: skill.id,
      key: skill.id,
      name: skill.name,
    });

    vi.mocked(generateCourseOutline).mockResolvedValue(
      taskResult({
        chapters: [
          interviewChapter("Entrevistas com perguntas situacionais", [extended.id]),
          interviewChapter("Negociação de salário", [missing.id]),
        ],
        uncoveredSkillKeys: [],
      }),
    );

    const result = await courseOutlineWorkflow({
      bands: [
        { level: "beginner", skills: [toRef(missing)] },
        {
          extend: [{ afterChapterId: existing.id, lessons: 12, skill: toRef(extended) }],
          level: "beginner",
          skills: [],
        },
      ],
      courseId: course.id,
      scope: { generalGoal: null, language: "pt", ownerId: null, targetLanguage: null },
    });

    expect(result).toMatchObject({ bandsWritten: 1, status: "written" });

    expect(
      vi
        .mocked(generateCourseOutline)
        .mock.calls.map(([params]) => [
          params.requiredSkills?.map((skill) => skill.key),
          params.extendSkills?.map((skill) => skill.key),
        ]),
    ).toStrictEqual([[[missing.id], [extended.id]]]);

    const placements = await prisma.courseChapter.findMany({
      include: { chapter: { select: { title: true } } },
      orderBy: { position: "asc" },
      where: { courseId: course.id },
    });

    expect(
      placements.map((placement) => [placement.position, placement.chapter.title]),
    ).toStrictEqual([
      [0, "Candidaturas e entrevistas"],
      [1, "Entrevistas com perguntas situacionais"],
      [2, "Negociação de salário"],
    ]);
  });

  it("takes the course over from a run that stalled instead of joining it forever", async () => {
    const [skill, course] = await Promise.all([skillFixture(), courseFixture()]);
    const chapter = await libraryChapterFixture();

    await Promise.all([
      prisma.chapterSkill.create({ data: { chapterId: chapter.id, skillId: skill.id } }),
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
    ]);

    const lesson = await libraryLessonFixture();

    await prisma.chapterLesson.create({
      data: { chapterId: chapter.id, lessonId: lesson.id, position: 0 },
    });

    const cancel = vi.fn(() => {
      mockHookConflict(null);
      return Promise.resolve();
    });

    vi.mocked(getRun).mockReturnValue({
      cancel,
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as unknown as ReturnType<typeof getRun>);

    mockHookConflict({ returnValue: new Promise(() => {}), runId: "stalled-run" });

    mockLastRunEvent("stalled-run", {
      createdAt: new Date(Date.now() - 60 * 60 * 1000),
      eventType: "step_started",
    });

    await expect(
      courseOutlineWorkflow({
        bands: [
          {
            level: "overview",
            skills: [{ description: skill.description, id: skill.id, key: "k", name: skill.name }],
          },
        ],
        courseId: course.id,
        scope,
      }),
    ).resolves.toStrictEqual({ bandsWritten: 0, chapterIds: [], status: "written" });

    expect(cancel).toHaveBeenCalledOnce();
  });

  it("waits for the run already writing the course, then writes what is still missing", async () => {
    const course = await courseFixture();
    mockHookConflict({ returnValue: Promise.resolve({ status: "written" }), runId: "owner-run" });

    const input = {
      bands: [{ level: "overview" as const, skills: [] }],
      courseId: course.id,
      scope,
    };

    await expect(courseOutlineWorkflow(input)).resolves.toStrictEqual({
      nextRunId: "started-run",
      status: "joined",
    });

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [{ ...input, attempt: 1 }]);

    expect(workflowWriteMock).toHaveBeenLastCalledWith(
      expect.stringContaining(
        '"entityId":"started-run","status":"started","step":"joinCourseOutline"',
      ),
    );
  });

  it("keeps its turn while its bands are still missing, however many runs held the course before it", async () => {
    const [course, skill] = await Promise.all([courseFixture(), skillFixture()]);
    mockHookConflict({ returnValue: Promise.resolve({ status: "written" }), runId: "other-run" });

    const input = {
      attempt: 1,
      bands: [
        {
          level: "advanced" as const,
          skills: [{ description: skill.description, id: skill.id, key: "k", name: skill.name }],
        },
      ],
      courseId: course.id,
      scope,
    };

    await expect(courseOutlineWorkflow(input)).resolves.toStrictEqual({
      nextRunId: "started-run",
      status: "joined",
    });

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [{ ...input, attempt: 2 }]);
  });

  it("stops waiting once the runs before it wrote everything it needed", async () => {
    const [skill, course] = await Promise.all([skillFixture(), courseFixture()]);
    const [chapter, lesson] = await Promise.all([libraryChapterFixture(), libraryLessonFixture()]);

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
      prisma.chapterLesson.create({
        data: { chapterId: chapter.id, lessonId: lesson.id, position: 0 },
      }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    ]);

    mockHookConflict({ returnValue: Promise.resolve({ status: "written" }), runId: "other-run" });

    await expect(
      courseOutlineWorkflow({
        bands: [
          {
            level: "beginner",
            skills: [{ description: skill.description, id: skill.id, key: "k", name: skill.name }],
          },
        ],
        courseId: course.id,
        scope,
      }),
    ).resolves.toStrictEqual({ status: "joined" });

    expect(start).not.toHaveBeenCalled();
  });

  it("fails visibly instead of dropping its bands when the course stays taken", async () => {
    const [course, skill] = await Promise.all([courseFixture(), skillFixture()]);
    mockHookConflict({ returnValue: Promise.resolve({ status: "written" }), runId: "other-run" });

    await expect(
      courseOutlineWorkflow({
        attempt: 1000,
        bands: [
          {
            level: "advanced",
            skills: [{ description: skill.description, id: skill.id, key: "k", name: skill.name }],
          },
        ],
        courseId: course.id,
        scope,
      }),
    ).rejects.toThrow(/still missing/u);

    expect(start).not.toHaveBeenCalled();
  });
});
