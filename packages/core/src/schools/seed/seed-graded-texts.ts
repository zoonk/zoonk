import "server-only";
import { tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { workInSchool } from "../access/work-in-school";
import { sealWords } from "../work/own-words";
import { toJson } from "../work/to-json";
import { listRubricPoints } from "../writing/rubrics";
import { TOP_LEVEL } from "../writing/writing-points";
import {
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

type Graded = {
  className: string;
  school: SeededSchool;
  subject: string;
  teacher: SeededName;
  /** What one of them typed for the last text, and what their teacher wrote back. Everybody else wrote on paper. */
  typed?: { name: SeededName; reply: string; text: string };
};

/** The age of a sixth grade, which is all of these. */
const AGE = 11;
const DAYS_AGO = [40, 3];

const TEXTS = {
  en: [
    { prompt: "Should homework end? Say what you think, and why.", title: "Homework" },
    {
      prompt: "Should phones stay at home? Say what you think, and why.",
      title: "Phones at school",
    },
  ],
  pt: [
    { prompt: "A lição de casa deveria acabar? Diga o que você pensa e por quê.", title: "Lição" },
    {
      prompt: "O celular deveria ficar em casa? Diga o que você pensa e por quê.",
      title: "Celular na escola",
    },
  ],
};

/** Steps for each point, by student: most are in the middle, and not everybody moves. */
const FIRST_LEVELS = [2, 3, 1, 2, 3, 2, 4, 1, 2, 3, 2, 2, 3];
const MOVES = [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0];
const STUDENT_STEP = 5;
const POINT_STEP = 3;

/** From "not there yet", for one student and one point of one of the two texts. */
function levelAt({ nth, point, student }: Record<"nth" | "point" | "student", number>): number {
  const place = student * STUDENT_STEP + point * POINT_STEP;
  const first = FIRST_LEVELS[place % FIRST_LEVELS.length] ?? 2;
  const move = nth === 0 || point === 0 ? 0 : (MOVES[(student + point) % MOVES.length] ?? 0);
  return Math.min(first + move, TOP_LEVEL);
}

async function seedOne({ className, school, subject, teacher, typed }: Graded): Promise<void> {
  const { classes, key, place } = school;
  const language = place === "BR" ? "pt" : "en";
  const students = classes.find(({ name }) => name === className)?.students ?? [];
  const teacherId = seededPersonId(key, teacher);

  const points = listRubricPoints({ age: AGE, kind: "opinion" }).map(
    ({ criterion, description, key: pointKey, steps }) => ({
      code: null,
      criterion: criterion[language] ?? "",
      description: description[language] ?? "",
      key: pointKey,
      stages: null,
      steps: steps.map((step) => step[language] ?? ""),
    }),
  );

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    for (const [nth, { prompt, title }] of TEXTS[language].entries()) {
      const id = seededId(key, "assignment", className, "opinion", String(nth));
      const at = new Date(Date.now() - (DAYS_AGO[nth] ?? 0) * MS_PER_DAY);
      const rubric = points.map((point) => ({ ...point, id: seededId(id, point.key) }));
      const of = { assignmentId: id, classId: seededClassId(key, className) };

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .insert(tables.assignments)
        .values({
          classId: of.classId,
          classSubjectId: seededSubjectId(key, { name: className, subject }),
          content: toJson({ language, prompt, rubric, textKind: "opinion" }),
          createdAt: at,
          givenById: teacherId,
          id,
          kind: "writing",
          title,
        })
        .onConflictDoNothing();

      const works = students.map((who, student) => ({
        ...of,
        decision: toJson({
          again: false,
          byId: teacherId,
          points: rubric.map((row, point) => ({
            id: row.id,
            level: levelAt({ nth, point, student }),
            reason: "",
            span: null,
          })),
        }),
        enrollmentId: seededEnrollmentId(key, who),
        finishedAt: at,
        id: seededId(key, "work", id, ...who),
        personId: seededPersonId(key, who),
        sentAt: at,
        startedAt: at,
        state: "finished" as const,
        ...(typed?.name.join(" ") === who.join(" ") &&
          nth === TEXTS[language].length - 1 && {
            reply: typed.reply,
            words: sealWords([typed.text]),
          }),
      }));

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await db.insert(tables.works).values(works).onConflictDoNothing();
    }
  });
}

/** Two texts on paper, a month apart, read for the same four points, so the second says who moved. */
export async function seedGradedTexts(classes: readonly Graded[]): Promise<void> {
  await Promise.all(classes.map((one) => seedOne(one)));
}
