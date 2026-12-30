import "server-only";
import { type Filter, db } from "@zoonk/db";
import { type AcademyCourse, getAcademy } from "./get-academy";
import { type TeamTopic, listTeamTopics } from "./team-topics";

export type TeamCourse = Pick<
  AcademyCourse,
  "id" | "imageUrl" | "kind" | "line" | "slug" | "title"
> & {
  /** What hiding, showing and ordering it name: the course in the page's main language. */
  placeId: string;
};

export type TeamAcademy = {
  hidden: TeamCourse[];
  /** The `placeId` of every course on the page that isn't how to use a product, in the page's one order. */
  ideas: string[];
  /** How to use each product, in the page's order. Each list trades places on its own. */
  howTo: { courses: TeamCourse[]; product: AcademyCourse["product"] }[];
  /** On no topic. They trade places with every topic's courses, as the page's one list of ideas. */
  loose: TeamCourse[];
  /** Every topic, one nobody sees yet included. */
  topics: ({ courses: TeamCourse[] } & TeamTopic)[];
};

const PLACE = {
  columns: { hiddenAt: true, kind: true, position: true },
  with: { course: { columns: { imageUrl: true } } },
} as const;

/** What the company took off its page, in the order it was there. */
async function readHidden({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}): Promise<TeamCourse[]> {
  const hidden = {
    hiddenAt: { isNotNull: true },
    product: { archivedAt: { isNull: true } },
  } satisfies Filter<"academyCourses">;

  const rows = await db.query.academyCourses.findMany({
    columns: { ...PLACE.columns, originalId: true },
    where: {
      OR: [{ originalId: { isNull: true }, ...hidden }, { original: hidden }],
      course: { archivedAt: { isNull: true }, organizationId },
      language,
    },
    with: {
      ...PLACE.with,
      course: { columns: { description: true, id: true, imageUrl: true, slug: true, title: true } },
      original: { ...PLACE },
    },
  });

  return rows
    .flatMap(
      ({ course: { description, id, imageUrl, slug, title }, original, originalId, ...own }) => {
        const { course, kind, position } = original ?? { ...own, course: { imageUrl } };

        return kind
          ? [
              {
                course: {
                  id,
                  imageUrl: course.imageUrl,
                  kind,
                  line: description ?? "",
                  placeId: originalId ?? id,
                  slug,
                  title,
                },
                position: position ?? 0,
              },
            ]
          : [];
      },
    )
    .toSorted((one, other) => one.position - other.position)
    .map(({ course }) => course);
}

async function readPlaceIds(courses: readonly AcademyCourse[]): Promise<Map<string, string>> {
  const rows = await db.query.academyCourses.findMany({
    columns: { courseId: true, originalId: true },
    where: { courseId: { in: courses.map(({ id }) => id) }, originalId: { isNotNull: true } },
  });

  return new Map(rows.map(({ courseId, originalId }) => [courseId, originalId ?? courseId]));
}

/** The page's courses as `getAcademy` draws them, with what its company needs to change them. */
export async function readTeamAcademy(place: {
  language: string;
  organizationId: string;
}): Promise<TeamAcademy> {
  const [academy, hidden, topics] = await Promise.all([
    getAcademy(place),
    readHidden(place),
    listTeamTopics(place),
  ]);

  const placeIds = await readPlaceIds(academy.courses);

  const toTeam = (courses: readonly AcademyCourse[]): TeamCourse[] =>
    courses.map(({ id, imageUrl, kind, line, slug, title }) => ({
      id,
      imageUrl,
      kind,
      line,
      placeId: placeIds.get(id) ?? id,
      slug,
      title,
    }));

  const ideas = academy.courses.filter(({ kind }) => kind === "why");
  const howTo = academy.courses.filter(({ kind }) => kind === "howTo");

  return {
    hidden,
    howTo: [...Map.groupBy(howTo, ({ product }) => product.id).values()].flatMap((courses) =>
      courses[0] ? [{ courses: toTeam(courses), product: courses[0].product }] : [],
    ),
    ideas: toTeam(ideas).map(({ placeId }) => placeId),
    loose: toTeam(ideas.filter(({ topicId }) => topicId === null)),
    topics: topics.map((topic) => ({
      ...topic,
      courses: toTeam(ideas.filter(({ topicId }) => topicId === topic.id)),
    })),
  };
}
