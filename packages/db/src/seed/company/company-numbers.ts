import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { type TransactionClient, foundRow, tables } from "../../index";

const LANGUAGE = "en";
const DAYS = 28;

/** The page's first lesson also plays in the company's help, where this many out of ten open it. */
const EMBEDDED = 6;

/** Of those who opened a lesson, how many out of ten stay to its last screen and press its button. */
const STAY = 6;
const GO_ON = 3;
const TENTHS = 10;

const ASKED = [
  { askCount: 9, words: "Can I send an invoice in two currencies?" },
  { askCount: 4, words: "how do i add my logo" },
  { askCount: 1, words: "Does it work with my bank in Portugal?" },
] as const;

const shareOf = (count: number, tenths: number) => Math.round((count * tenths) / TENTHS);

const openedOn = ({ day, place }: { day: number; place: number }) =>
  Math.max(1, 14 - place * 4 - Math.floor(day / 4));

export async function writeCompanyNumbers(
  db: TransactionClient,
  {
    companyId,
    courseIds,
    now,
    organizationId,
  }: {
    companyId: (row: string) => string;
    courseIds: readonly string[];
    now: Date;
    organizationId: string;
  },
): Promise<void> {
  const placed = await db.query.chapterLessons.findMany({
    orderBy: { position: "asc" },
    where: {
      chapter: { courses: { courseId: { in: [...courseIds] } } },
      lesson: { contentStatus: "completed" },
    },
    with: {
      lesson: {
        columns: { id: true, title: true },
        with: {
          steps: {
            columns: { id: true, originId: true },
            orderBy: { position: "asc" },
            where: { retiredAt: { isNull: true }, staged: false },
          },
        },
      },
    },
  });

  const days = Array.from({ length: DAYS }, (_, day) => ({
    date: new Date(toUTCMidnight(now).getTime() - day * MS_PER_DAY),
    day,
  }));

  const visits = placed.flatMap(({ lesson }, place) =>
    days.map(({ date, day }) => ({
      date,
      isEmbedded: place === 0,
      lesson,
      opened: openedOn({ day, place }),
    })),
  );

  const lessonDays = visits.map(({ date, isEmbedded, lesson, opened }) => {
    const embeddedOpened = isEmbedded ? shareOf(opened, EMBEDDED) : 0;

    return {
      day: date,
      embeddedFinished: shareOf(embeddedOpened, STAY),
      embeddedOpened,
      embeddedWentOn: shareOf(embeddedOpened, GO_ON),
      finished: shareOf(opened, STAY),
      lessonId: lesson.id,
      opened,
      wentOn: shareOf(opened, GO_ON),
    };
  });

  const screenDays = visits.flatMap(({ date, lesson: { id: lessonId, steps }, opened }) =>
    steps.map(({ id, originId }, index) => {
      const left = (opened * (TENTHS - STAY) * index) / (TENTHS * Math.max(1, steps.length - 1));
      return { day: date, lessonId, reached: Math.round(opened - left), screenId: originId ?? id };
    }),
  );

  const { brandLessonDays, brandProblems, brandScreenDays } = tables;

  if (lessonDays.length > 0 && screenDays.length > 0) {
    await db.insert(brandLessonDays).values(lessonDays).onConflictDoNothing();
    await db.insert(brandScreenDays).values(screenDays).onConflictDoNothing();
  }

  await db
    .insert(brandProblems)
    .values(
      ASKED.map(({ askCount, words }) => ({
        askCount,
        fromVisitor: true,
        id: companyId(`ask:${words}`),
        identityKey: `visitor:${words.toLowerCase()}`,
        language: LANGUAGE,
        organizationId,
        summary: words,
        title: words,
      })),
    )
    .onConflictDoNothing();

  await writeNamedFinishes(db, {
    lessons: placed.map(({ lesson }) => lesson),
    now,
    organizationId,
  });
}

async function writeNamedFinishes(
  db: TransactionClient,
  {
    lessons,
    now,
    organizationId,
  }: { lessons: readonly { id: string; title: string }[]; now: Date; organizationId: string },
): Promise<void> {
  const person = { emailVerified: true, name: "Ana Prates", role: "member" };

  const { id: userId } = foundRow(
    await db
      .insert(tables.users)
      .values({ ...person, email: "company-customer@zoonk.test" })
      .onConflictDoUpdate({ set: person, target: tables.users.email })
      .returning(),
  );

  await db
    .insert(tables.brandPeople)
    .values({ consentedAt: now, organizationId, userId })
    .onConflictDoNothing();

  const finishes = lessons
    .slice(0, 2)
    .map(({ id, title }, index) => ({
      finishedAt: new Date(now.getTime() - (index + 1) * MS_PER_DAY),
      lessonId: id,
      lessonTitle: title,
      organizationId,
      userId,
    }));

  if (finishes.length > 0) {
    await db.insert(tables.brandFinishes).values(finishes).onConflictDoNothing();
  }
}
