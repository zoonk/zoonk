import "server-only";
import { type CvReading } from "@zoonk/ai/tasks/people/read-cv";
import { type TransactionClient, db, sql, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { readSocialLink } from "@zoonk/utils/social-links";
import { normalizeString } from "@zoonk/utils/string";
import { getPublicBrandWhere } from "../../../brands/directory/list-brands";
import { settlePageMission } from "../../mission/settle-page-mission";
import { type OrderedSection, findNextPosition } from "../../profile/_utils/page-writes";
import { PAGE_ROW_LIMITS, PAGE_TEXT_LIMITS } from "../../profile/page-limits";

type CvRole = CvReading["roles"][number];

export type FilledPage = { links: number; projects: number; roles: number; skills: number };

type Page = Awaited<ReturnType<typeof readPage>>;

/** Their page's own limit on each text, met between words. */
function fitTo(limit: number, text: string): string {
  if (text.length <= limit) {
    return text;
  }

  const cut = text.slice(0, limit);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), limit / 2)).trim();
}

function toKey(...words: (string | null)[]): string {
  return JSON.stringify(
    words.map((word) => normalizeString(word ?? "").replaceAll(/[^\p{L}\p{N}+#]/gu, "")),
  );
}

async function readPage(tx: TransactionClient, userId: string) {
  const [user, certificates] = await Promise.all([
    tx.query.users.findFirst({
      columns: {},
      where: { id: userId },
      with: {
        profile: { columns: { publishedAt: true } },
        profileLinks: true,
        profileRoles: true,
        profileSkills: true,
        projects: true,
      },
    }),
    tx.query.certificates.findMany({ columns: { title: true }, where: { userId } }),
  ]);

  if (!user) {
    throw new Error("The CV's account is gone");
  }

  return { ...user, certificates };
}

/** Only what's new, once each, while there's room for it. */
function onlyNew<Item>({
  items,
  keyOf,
  known,
  section,
}: {
  items: readonly Item[];
  keyOf: (item: Item) => string;
  known: readonly string[];
  section: keyof typeof PAGE_ROW_LIMITS;
}): Item[] {
  const taken = new Set(known);

  const fresh = new Map(
    items.map((item) => [keyOf(item), item] as const).filter(([key]) => !taken.has(key)),
  );

  return [...fresh.values()].slice(0, Math.max(0, PAGE_ROW_LIMITS[section] - known.length));
}

/** The company a job names, when one page and no other has that name. It shows nothing by itself. */
async function findCompanies(tx: TransactionClient, roles: readonly CvRole[]) {
  const names = [
    ...new Set(
      roles.filter(({ kind }) => kind === "work").map(({ placeName }) => placeName.toLowerCase()),
    ),
  ];

  if (names.length === 0) {
    return new Map<string, string>();
  }

  const companies = await tx.query.organizations.findMany({
    columns: { id: true, name: true },
    where: {
      AND: [getPublicBrandWhere()],
      RAW: (row) => sql`lower(${row.name}) = ANY(${sql.param(names)}::text[])`,
    },
  });

  const byName = Map.groupBy(companies, ({ name }) => name.toLowerCase());

  return new Map(
    [...byName].flatMap(([name, [company, other]]) =>
      company && !other ? [[name, company.id] as const] : [],
    ),
  );
}

type Writer = { isShown: boolean; page: Page; tx: TransactionClient; userId: string };

async function addRoles({ isShown, page, reading, tx, userId }: Writer & { reading: CvReading }) {
  const roles = onlyNew({
    items: reading.roles,
    keyOf: (role) => toKey(role.kind, role.title, role.placeName),
    known: page.profileRoles.map((role) => toKey(role.kind, role.title, role.placeName)),
    section: "roles",
  });

  if (roles.length === 0) {
    return [];
  }

  const companies = await findCompanies(tx, roles);

  return tx
    .insert(tables.profileRoles)
    .values(
      roles.map((role) => ({
        ...role,
        isShown,
        line: role.line && fitTo(PAGE_TEXT_LIMITS.roleLine, role.line),
        organizationId:
          role.kind === "work" ? (companies.get(role.placeName.toLowerCase()) ?? null) : null,
        placeName: fitTo(PAGE_TEXT_LIMITS.placeName, role.placeName),
        title: fitTo(PAGE_TEXT_LIMITS.roleTitle, role.title),
        userId,
      })),
    )
    .returning({ id: tables.profileRoles.id, placeName: tables.profileRoles.placeName });
}

/** The next places in this part of the page, from the first free one. */
async function withPositions<Row extends object>({
  rows,
  section,
  tx,
  userId,
}: Pick<Writer, "tx" | "userId"> & { rows: readonly Row[]; section: OrderedSection }) {
  const first = await findNextPosition(tx, { section, userId });
  return rows.map((row, index) => ({ ...row, position: first + index, userId }));
}

async function addProjects({
  isShown,
  page,
  reading,
  roles,
  tx,
  userId,
}: Writer & { reading: CvReading; roles: { id: string; placeName: string }[] }) {
  const projects = onlyNew({
    items: reading.projects,
    keyOf: ({ title }) => toKey(title),
    known: page.projects.map(({ title }) => toKey(title)),
    section: "projects",
  });

  if (projects.length === 0) {
    return 0;
  }

  const rows = projects.map(({ line, placeName, title, url }) => ({
    isShown,
    line: line && fitTo(PAGE_TEXT_LIMITS.projectLine, line),
    roleId: roles.find((role) => role.placeName === placeName)?.id ?? null,
    title: fitTo(PAGE_TEXT_LIMITS.projectTitle, title),
    url: url && url.length <= PAGE_TEXT_LIMITS.url ? url : null,
  }));

  const placed = await withPositions({ rows, section: "projects", tx, userId });
  await tx.insert(tables.projects).values(placed);
  return rows.length;
}

async function addSkills({ isShown, page, reading, tx, userId }: Writer & { reading: CvReading }) {
  const names = [...page.profileSkills, ...page.certificates.map(({ title }) => ({ name: title }))];

  const skills = onlyNew({
    items: reading.skills.map((name) => fitTo(PAGE_TEXT_LIMITS.skill, name)),
    keyOf: (name) => toKey(name),
    known: names.flatMap(({ name }) => (name ? [toKey(name)] : [])),
    section: "skills",
  });

  if (skills.length === 0) {
    return 0;
  }

  const rows = skills.map((name) => ({ isShown, name }));
  const placed = await withPositions({ rows, section: "skills", tx, userId });
  await tx.insert(tables.profileSkills).values(placed);
  return rows.length;
}

async function addLinks({ isShown, page, reading, tx, userId }: Writer & { reading: CvReading }) {
  const links = onlyNew({
    items: reading.links
      .map((url) => readSocialLink(url)?.url ?? url)
      .filter((url) => url.length <= PAGE_TEXT_LIMITS.url),
    keyOf: (url) => toKey(url),
    known: page.profileLinks.map(({ url }) => toKey(url)),
    section: "links",
  });

  if (links.length === 0) {
    return 0;
  }

  const rows = links.map((url) => ({ isShown, url }));
  const placed = await withPositions({ rows, section: "links", tx, userId });
  await tx.insert(tables.profileLinks).values(placed).onConflictDoNothing();
  return rows.length;
}

/**
 * What a CV says that the page doesn't yet. It never changes a row that's there, and never publishes:
 * on a page others read, all of it lands with its switch off.
 */
export async function fillPageFromCv({
  reading,
  userId,
}: {
  reading: CvReading;
  userId: string;
}): Promise<FilledPage> {
  return db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    const page = await readPage(tx, userId);
    const writer = { isShown: !page.profile?.publishedAt, page, reading, tx, userId };
    const roles = await addRoles(writer);
    const projects = await addProjects({ ...writer, roles });
    const skills = await addSkills(writer);
    const links = await addLinks(writer);
    await settlePageMission(tx, { userId });

    return { links, projects, roles: roles.length, skills };
  });
}
