import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { yearRulesSchema } from "../places/year-schema";
import { listTextWords } from "../reading/follow-reading";
import { type Reading } from "../reading/reading-place";
import { ENGLISH_TEXTS } from "../reading/texts/en";
import { sealWords } from "../work/own-words";
import { toJson } from "../work/to-json";
import { toStoredRead, toUnsureRead } from "../writing/first-read";
import { listRubricPoints } from "../writing/rubrics";
import {
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

type Read = {
  /** In the rubric's order: the facts, the why, how it's put together, spelling and punctuation. */
  points: readonly (readonly [quote: string | null, reason: string])[];
  note: string;
};

type Report = { name: SeededName; pastedAt?: string; read: Read | null; text: string };

const REPORTS: readonly Report[] = [
  {
    name: ["Noah", "Reyes"],
    read: {
      note: "You kept the water the same for both plants, so a reader can trust what you found. In your last lines you say plants eat light. What do you think the plant makes with it?",
      points: [
        [
          "The plant in the light grew 6 cm. The plant in the dark grew 2 cm and its leaves turned yellow.",
          "Gives a number for both plants",
        ],
        ["This proves plants eat light.", "Says light is food, which the result doesn’t show"],
        [
          "Next time we would use more plants, because one plant could just be weak.",
          "Goes from the test to the result to what’s next",
        ],
        [null, "Every sentence reads cleanly"],
      ],
    },
    text: "We put one plant in the light and one in a dark box for two weeks. Both plants got the same water, so the light was the only thing we changed.\n\nThe plant in the light grew 6 cm. The plant in the dark grew 2 cm and its leaves turned yellow. This proves plants eat light.\n\nNext time we would use more plants, because one plant could just be weak.",
  },
  {
    name: ["Kira", "Lund"],
    read: {
      note: "The yellow leaves are a detail most people would miss, and they show the dark plant was in trouble. How much did each plant grow? Even a guess in fingers would help someone picture it.",
      points: [
        ["the one by the window got a lot bigger", "Says bigger, with no size for either plant"],
        [
          "I think it was looking for the light becuase it bent to the crack in the door.",
          "Gives a reason from what the plant did",
        ],
        [
          "Then on friday I opened the cupboard.",
          "Follows the week in order, all in one paragraph",
        ],
        ["becuase", "Look again at “becuase” and at “friday”"],
      ],
    },
    text: "On monday I put my plants in there places. One was by the window and one was in the cupboard. I gave them water every day. Then on friday I opened the cupboard. The leaves were yellow and it was long and thin like a noodle, and the one by the window got a lot bigger. I think it was looking for the light becuase it bent to the crack in the door.",
  },
  {
    name: ["Elena", "Voss"],
    read: null,
    text: "the plant one died the other one didnt so i think thats it because light and also my brother knocked it over on wednesday so maybe it was that",
  },
  {
    name: ["Omar", "Saleh"],
    pastedAt: "2026-12-22T22:02:00.000Z",
    read: {
      note: "Your table of days makes it easy to see when the dark plant stopped growing. You explain photosynthesis in the last part. Where in your own plants did you see it happen?",
      points: [
        [
          "Day 3: light 4 cm, dark 4 cm. Day 7: light 7 cm, dark 5 cm.",
          "Compares both plants on the same days",
        ],
        [
          "Photosynthesis is the process by which green plants convert light energy into chemical energy.",
          "Names the process, but not where your plants show it",
        ],
        ["Day 3: light 4 cm, dark 4 cm.", "Starts with the days, then jumps to the explanation"],
        [null, "Words and marks are in place"],
      ],
    },
    text: "I measured both plants with a ruler after school.\n\nDay 3: light 4 cm, dark 4 cm. Day 7: light 7 cm, dark 5 cm. Day 10: light 9 cm, dark 5 cm.\n\nThe dark one stopped after a week.\n\nPhotosynthesis is the process by which green plants convert light energy into chemical energy. This energy is stored in carbohydrate molecules, such as sugars, which are synthesized from carbon dioxide and water.",
  },
];

/** What two students got wrong in the text everyone read, and how fast each one read it. */
const HARD = ["centuries", "opposite", "weaker"];
const SLOWEST = 96;
const FASTER = [0, 31, 12, 44, 58, 7, 25, 39, 51, 18];
const NOW = new Date();
const MONTHS_AGO = 30;
/** Ava's own, a month apart, so her page has something to grow from. */
const AVA_BEFORE = [112, 118, 121];

type Given = { classId: string; db: SchoolsDb; key: string; teacherId: string };

function readAt({ pace, text, missed }: { missed: readonly string[]; pace: number; text: string }) {
  const words = listTextWords(text);

  return {
    isSure: true,
    kind: "reading",
    missed: missed.flatMap((word) => {
      const index = words.findIndex((one) => one.text.startsWith(word));
      return index === -1 ? [] : [index];
    }),
    pace,
    read: words.length,
    sentMs: 0,
  } satisfies Reading;
}

async function seedReports({ classId, db, key, teacherId }: Given) {
  const { gradeKeys, year } = foundRow(
    await db.query.schoolClasses.findFirst({ where: { id: classId }, with: { year: true } }),
  );

  const age = yearRulesSchema
    .parse(year.rules)
    .stages.flatMap((stage) => stage.grades)
    .find((grade) => gradeKeys.includes(grade.key))?.age;

  if (age === undefined) {
    return;
  }

  const id = seededId(key, "assignment", "report");

  const rubric = listRubricPoints({ age, kind: "report" }).map(
    ({ criterion, description, key: pointKey, steps }) => ({
      code: null,
      criterion: criterion.en ?? "",
      description: description.en ?? "",
      id: seededId(id, criterion.en ?? ""),
      key: pointKey,
      stages: null,
      steps: steps.map((step) => step.en ?? ""),
    }),
  );

  await db
    .insert(tables.assignments)
    .values({
      classId,
      classSubjectId: seededSubjectId(key, { name: "6A", subject: "science" }),
      content: toJson({
        language: "en",
        prompt: "What did your two plants show? Write it for someone who wasn’t there.",
        rubric,
        textKind: "report",
      }),
      givenById: teacherId,
      id,
      kind: "writing",
      title: "Two plants",
    })
    .onConflictDoNothing();

  await db
    .insert(tables.works)
    .values(
      REPORTS.map(({ name, pastedAt, read, text }) => ({
        assignmentId: id,
        classId,
        enrollmentId: seededEnrollmentId(key, name),
        finishedAt: NOW,
        firstRead: toJson(
          read
            ? toStoredRead({
                model: null,
                read: {
                  canRead: true,
                  note: read.note,
                  points: read.points.map(([quote, reason], index) => ({
                    id: rubric[index]?.id ?? "",
                    quote,
                    reason,
                  })),
                },
                rubric,
                text,
              })
            : toUnsureRead(null),
        ),
        id: seededId(key, "work", "report", ...name),
        personId: seededPersonId(key, name),
        ...(pastedAt && { place: toJson({ pastedAt: [pastedAt] }) }),
        state: "handedIn" as const,
        words: sealWords([text]),
      })),
    )
    .onConflictDoNothing();
}

function findText(key: string) {
  return ENGLISH_TEXTS.find((one) => one.key === key);
}

async function seedReadings({
  classId,
  db,
  key,
  students,
  teacherId,
}: Given & { students: readonly SeededName[] }) {
  const [ava, ...others] = students;
  const classSubjectId = seededSubjectId(key, { name: "6A", subject: "english" });
  const bridge = findText("en-the-bridge-of-roots");

  const earlier = [
    "en-the-octopus-escapes",
    "en-the-lion-and-the-mouse",
    "en-the-crow-and-the-pitcher",
  ];

  const next = findText("en-the-north-wind-and-the-sun");

  if (!ava || !bridge || !next) {
    return;
  }

  const give = async ({ at, text }: { at: Date; text: typeof bridge }) => {
    const id = seededId(key, "assignment", text.key);

    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toJson({
          author: text.author ?? null,
          language: "en",
          text: text.text,
          title: text.title,
        }),
        createdAt: at,
        givenById: teacherId,
        id,
        kind: "readAloud",
        title: text.title,
      })
      .onConflictDoNothing();

    return id;
  };

  const read = async ({
    assignmentId,
    at,
    name,
    reading,
  }: {
    assignmentId: string;
    at: Date;
    name: SeededName;
    reading: Reading;
  }) => {
    await db
      .insert(tables.works)
      .values({
        assignmentId,
        classId,
        enrollmentId: seededEnrollmentId(key, name),
        finishedAt: at,
        firstRead: toJson(reading),
        id: seededId(key, "work", assignmentId, ...name),
        personId: seededPersonId(key, name),
        state: "finished",
      })
      .onConflictDoNothing();
  };

  for (const [index, textKey] of earlier.entries()) {
    const text = findText(textKey);
    const at = new Date(NOW.getTime() - (earlier.length - index) * MONTHS_AGO * MS_PER_DAY);

    if (text) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const assignmentId = await give({ at, text });
      const pace = AVA_BEFORE[index] ?? SLOWEST;
      const reading = readAt({ missed: [], pace, text: text.text });
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await read({ assignmentId, at, name: ava, reading });
    }
  }

  const today = new Date(NOW.getTime() - MS_PER_MINUTE);
  const bridgeId = await give({ at: today, text: bridge });

  for (const [index, faster] of FASTER.entries()) {
    const name = others[index];

    const reading = readAt({
      missed: HARD.filter((_, at) => (index + at) % HARD.length === 0),
      pace: SLOWEST + faster,
      text: bridge.text,
    });

    if (name) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await read({ assignmentId: bridgeId, at: NOW, name, reading });
    }
  }
}

/** Lab reports already read first, and a text some of the class has read aloud. */
export async function seedClassWriting({
  className,
  school: { classes, key },
  teacher,
}: {
  className: string;
  school: SeededSchool;
  teacher: SeededName;
}): Promise<void> {
  const { students = [] } = classes.find(({ name }) => name === className) ?? {};

  const given = {
    classId: seededClassId(key, className),
    key,
    teacherId: seededPersonId(key, teacher),
  };

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    await seedReports({ ...given, db });
    await seedReadings({ ...given, db, students });
  });
}
