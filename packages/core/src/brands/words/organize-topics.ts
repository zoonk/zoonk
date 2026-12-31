import "server-only";
import {
  type AcademyTopic,
  type OrganizeAcademyParams,
  organizeAcademy,
} from "@zoonk/ai/tasks/brands/organize-academy";
import { type TransactionClient, db, foundRow, matching, max, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { normalizeString } from "@zoonk/utils/string";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { PRODUCT_ORDER } from "../products/product-order";
import { sitePageTags } from "../sites/get-site";
import { PLACED_COURSE, UNFILED_COURSE, settleTopics, takeTopics } from "./owed-words";
import { listPageLanguages } from "./page-languages";
import { topicsWithCourses } from "./topic-courses";

/** One call's worth. The rest stay owed for the next run. */
const MAX_COURSES = 60;
const MAX_PRODUCTS = 40;
/** Enough of a topic's courses to tell what it's for. */
const TITLES_PER_TOPIC = 6;

type Run = { organizationId: string; owedAt: Date; runId: string };

async function loadPage({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}) {
  const [organization, products, topics, courses] = await Promise.all([
    db.query.organizations
      .findFirst({ columns: { name: true }, where: { id: organizationId } })
      .then(foundRow),
    db.query.products.findMany({
      columns: { description: true, id: true, name: true },
      limit: MAX_PRODUCTS,
      orderBy: PRODUCT_ORDER,
      where: { archivedAt: { isNull: true }, organizationId },
      with: { words: { columns: { line: true }, where: { language } } },
    }),
    db.query.brandTopics.findMany({
      ...topicsWithCourses(PLACED_COURSE),
      where: { organizationId },
    }),
    db.query.courses.findMany({
      columns: { description: true, id: true, title: true },
      limit: MAX_COURSES,
      orderBy: { id: "asc" },
      where: { AND: [UNFILED_COURSE, { organizationId }] },
      with: {
        academyCourse: { columns: { line: true }, with: { product: { columns: { name: true } } } },
        product: { columns: { name: true } },
      },
    }),
  ]);

  return { company: organization.name, courses, products, topics };
}

type Page = Awaited<ReturnType<typeof loadPage>>;

function toParams({
  languages,
  page: { company, courses, products, topics },
}: {
  languages: string[];
  page: Page;
}): OrganizeAcademyParams {
  return {
    company,
    courses: courses.map(({ academyCourse, description, product, title }) => ({
      line: academyCourse?.line ?? description ?? "",
      product: academyCourse?.product?.name ?? product?.name ?? company,
      title,
    })),
    languages,
    products: products.map(({ description, name, words: [words] }) => ({
      line: words?.line ?? description,
      name,
    })),
    topics: topics.map((topic) => ({
      courses: topic.courses.slice(0, TITLES_PER_TOPIC).map(({ title }) => title),
      names: Object.fromEntries(topic.words.map(({ language, name }) => [language, name])),
    })),
  };
}

async function addTopic(tx: TransactionClient, organizationId: string): Promise<string> {
  const [last] = await tx
    .select({ position: max(tables.brandTopics.position) })
    .from(tables.brandTopics)
    .where(matching.brandTopics({ organizationId }));

  const { id } = foundRow(
    await tx
      .insert(tables.brandTopics)
      .values({ organizationId, position: (last?.position ?? -1) + 1 })
      .returning({ id: tables.brandTopics.id }),
  );

  return id;
}

/**
 * The topic these courses go on, with a name in each language it lacks. The company may have renamed
 * or removed it, or made one of the same name, while the model read the page.
 */
async function openTopic(
  tx: TransactionClient,
  {
    organizationId,
    topic: { existing, names },
    topics,
  }: { organizationId: string; topic: AcademyTopic; topics: Page["topics"] },
): Promise<string | null> {
  const known = existing === null ? null : topics[existing];

  const words = await tx.query.brandTopicWords.findMany({ where: { topic: { organizationId } } });

  const written = Object.entries(names).flatMap(([language, name]) =>
    name ? [{ language, name }] : [],
  );

  const taken = (said: { language: string; name: string }) =>
    words.find(
      ({ language, name }) =>
        language === said.language && normalizeString(name) === normalizeString(said.name),
    )?.topicId;

  if (known && !words.some(({ topicId }) => topicId === known.id)) {
    return null;
  }

  const namesake = written.map((said) => taken(said)).find(Boolean);
  const topicId = known?.id ?? namesake ?? (await addTopic(tx, organizationId));
  const free = written.filter((said) => !taken(said));

  if (free.length > 0) {
    await tx
      .insert(tables.brandTopicWords)
      .values(free.map((said) => ({ ...said, topicId })))
      .onConflictDoNothing();
  }

  return topicId;
}

async function saveTopics({
  organizationId,
  owedAt,
  page,
  topics,
}: Omit<Run, "runId"> & { page: Page; topics: readonly AcademyTopic[] }): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });
    const opened: (string | null)[] = [];

    for (const topic of topics) {
      // oxlint-disable-next-line no-await-in-loop -- Topics take their places in order.
      const topicId = await openTopic(tx, { organizationId, topic, topics: page.topics });
      opened.push(topicId);
      const ids = topic.courses.flatMap((index) => page.courses[index]?.id ?? []);

      if (topicId && ids.length > 0) {
        // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
        await tx
          .update(tables.courses)
          .set({ brandTopicId: topicId })
          .where(matching.courses({ brandTopicId: { isNull: true }, id: { in: ids } }));
      }
    }

    // What a removed topic was to hold, and what didn't fit in this call, go in the next run.
    if (page.courses.length < MAX_COURSES && !opened.includes(null)) {
      await settleTopics(tx, { organizationId, owedAt });
    }
  });
}

/** What a brand's page lacks: a topic for a course, or a topic's name in a language it's read in. */
async function findWork(organizationId: string) {
  const languages = await listPageLanguages(organizationId);
  const [language] = languages;

  if (!language) {
    return null;
  }

  const page = await loadPage({ language, organizationId });

  const lacksName = page.topics.some(({ words }) =>
    languages.some((code) => !words.some((said) => said.language === code)),
  );

  return page.courses.length > 0 || lacksName ? { languages, page } : null;
}

/**
 * Internal workflow bridge. Counts a run that has something to do. Null when there's nothing, which
 * then stops being owed, so what waits for the topics goes on.
 */
export async function takeTopicWork(organizationId: string): Promise<Date | null> {
  // Read first, so a course added meanwhile is still owed a topic.
  const { topicsOwedAt } = foundRow(
    await db.query.organizations.findFirst({
      columns: { topicsOwedAt: true },
      where: { id: organizationId },
    }),
  );

  if (await findWork(organizationId)) {
    return takeTopics(organizationId);
  }

  if (topicsOwedAt) {
    await settleTopics(db, { organizationId, owedAt: topicsOwedAt });
  }

  return null;
}

/**
 * Internal workflow bridge. Puts each course of a brand's page that's on no topic on one, and names
 * every topic in each language the page is read in. A name someone gave stays.
 */
export async function organizeTopics({ organizationId, owedAt, runId }: Run): Promise<void> {
  const work = await findWork(organizationId);

  if (!work) {
    return;
  }

  const { data } = await organizeAcademy({ ...toParams(work), analytics: { traceId: runId } });
  await saveTopics({ organizationId, owedAt, page: work.page, topics: data.topics });
  revalidateCourseContent(sitePageTags(organizationId));
}
