import { normalizeString } from "@zoonk/utils/string";
import { type TransactionClient, tables } from "../../index";
import { SEED_PROVENANCE } from "../_utils/provenance";

type AcademyCourse = { lessons: string[]; line: string; title: string };

/** After the course whose lessons are written, which leads the page. */
const IDEAS: AcademyCourse[] = [
  {
    lessons: [
      "Pick your share",
      "Open a second account",
      "Move it the same day",
      "Check it in spring",
    ],
    line: "Move a share of each payment the day it lands.",
    title: "Set aside tax before you spend it",
  },
  {
    lessons: [
      "Choose the date",
      "Write two sentences",
      "Answer the first no",
      "Send the new price",
    ],
    line: "Tell customers the new price and the date. Reasons invite a debate.",
    title: "Raise your price without the speech",
  },
  {
    lessons: [
      "Name what’s included",
      "Spot the extra work",
      "Price it on the spot",
      "Put it in writing",
    ],
    line: "Name what’s outside the price before you start.",
    title: "The job that grew while you worked",
  },
  {
    lessons: [
      "Find your average month",
      "Pay yourself that",
      "Save the good months",
      "Plan the slow ones",
    ],
    line: "Pay yourself the same amount each month from what the good ones left.",
    title: "A slow month doesn’t have to hurt",
  },
];

const HOW_TO: AcademyCourse[] = [
  {
    lessons: ["Start from a finished job", "Check the lines", "Send it", "See when it’s opened"],
    line: "Start from a finished job, so the lines are already written.",
    title: "Send your first invoice from your phone",
  },
  {
    lessons: [
      "Turn reminders on",
      "Pick the days",
      "Change the words",
      "Stop one that isn’t needed",
    ],
    line: "Two reminders are enough. The third should be a call.",
    title: "Let it remind your customer for you",
  },
  {
    lessons: ["Sort by oldest", "Read one customer’s history", "Send one reminder", "Mark it paid"],
    line: "Sort by oldest. The newest ones usually sort themselves out.",
    title: "See who still owes you",
  },
];

export async function writeAcademy({
  companyId,
  language,
  leadId,
  organizationId,
  db,
  productId,
}: {
  companyId: (row: string) => string;
  language: string;
  leadId: string;
  organizationId: string;
  db: TransactionClient;
  productId: string;
}): Promise<void> {
  const shelfId = companyId("shelf");

  await db
    .insert(tables.academyShelves)
    .values({ id: shelfId, organizationId, position: 0 })
    .onConflictDoNothing({ target: tables.academyShelves.id });

  await db
    .insert(tables.academyShelfTitles)
    .values({ language, shelfId, title: "People who work for themselves" })
    .onConflictDoNothing({
      target: [tables.academyShelfTitles.shelfId, tables.academyShelfTitles.language],
    });

  const place = { language, productId, shelfId };

  const lead = {
    ...place,
    kind: "idea" as const,
    line: "Most late payers forgot. One note before the day beats three after.",
    plan: ["Put a day on it", "Send it the same day", "Remind them early"].map((title) => ({
      does: null,
      title,
    })),
    position: 0,
  };

  await db
    .insert(tables.academyCourses)
    .values({ ...lead, courseId: leadId })
    .onConflictDoUpdate({ set: lead, target: tables.academyCourses.courseId });

  const listed = [
    ...IDEAS.map((course, index) => ({ course, kind: "idea" as const, position: index + 1 })),
    ...HOW_TO.map((course, position) => ({ course, kind: "howTo" as const, position })),
  ];

  await Promise.all(
    listed.map(async ({ course: { lessons, line, title }, kind, position }) => {
      const id = companyId(`academy:${title}`);
      const plan = lessons.map((lesson) => ({ does: null, title: lesson }));
      const row = { ...place, kind, line, plan, position };

      const course = {
        description: line,
        language,
        normalizedTitle: normalizeString(title),
        organizationId,
        outlineStatus: "pending" as const,
        slug: normalizeString(title).replaceAll(" ", "-"),
        title,
        ...SEED_PROVENANCE,
      };

      await db
        .insert(tables.courses)
        .values({ ...course, id })
        .onConflictDoUpdate({ set: course, target: tables.courses.id });

      await db
        .insert(tables.academyCourses)
        .values({ ...row, courseId: id })
        .onConflictDoUpdate({ set: row, target: tables.academyCourses.courseId });
    }),
  );
}
