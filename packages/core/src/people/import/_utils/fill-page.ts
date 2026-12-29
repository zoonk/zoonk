import "server-only";
import { type CvReading } from "@zoonk/ai/tasks/people/read-cv";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { readSocialLink } from "@zoonk/utils/social-links";
import { normalizeString } from "@zoonk/utils/string";
import { askForBrands } from "../../brands/ask";
import { settlePageMission } from "../../mission/settle-page-mission";
import { type OrderedSection, findNextPosition } from "../../profile/_utils/page-writes";
import { PAGE_ROW_LIMITS, PAGE_TEXT_LIMITS } from "../../profile/page-limits";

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

/** The CV as a page would hold it, so what's compared with the page is what was stored there. */
function fitToPage({ links, projects, roles, skills }: CvReading): CvReading {
  const limits = PAGE_TEXT_LIMITS;

  return {
    links: links
      .map((url) => readSocialLink(url)?.url ?? url)
      .filter((url) => url.length <= limits.url),
    projects: projects.map(({ line, placeName, title, url }) => ({
      line: line && fitTo(limits.projectLine, line),
      placeName: placeName && fitTo(limits.placeName, placeName),
      title: fitTo(limits.projectTitle, title),
      url: url && url.length <= limits.url ? url : null,
    })),
    roles: roles.map((role) => ({
      ...role,
      line: role.line && fitTo(limits.roleLine, role.line),
      placeName: fitTo(limits.placeName, role.placeName),
      title: fitTo(limits.roleTitle, role.title),
    })),
    skills: skills.map((name) => fitTo(limits.skill, name)),
  };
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

type Writer = { isShown: boolean; page: Page; tx: TransactionClient; userId: string };

type DatedRole = Pick<CvReading["roles"][number], "kind" | "placeName" | "startedYear" | "title">;

const toRoleKey = ({ kind, placeName, title }: DatedRole) => toKey(kind, title, placeName);

const toStintKey = (role: DatedRole) =>
  toKey(toRoleKey(role), role.startedYear === null ? null : String(role.startedYear));

/** Somebody can have the same job twice. One without its year could be either time, so it's no other. */
function isSameStint(role: DatedRole, other: DatedRole): boolean {
  return (
    toRoleKey(role) === toRoleKey(other) &&
    (role.startedYear === null ||
      other.startedYear === null ||
      role.startedYear === other.startedYear)
  );
}

async function addRoles({ isShown, page, reading, tx, userId }: Writer & { reading: CvReading }) {
  const roles = onlyNew({
    items: reading.roles.filter(
      (role) => !page.profileRoles.some((known) => isSameStint(role, known)),
    ),
    keyOf: toStintKey,
    known: page.profileRoles.map((role) => toStintKey(role)),
    section: "roles",
  });

  if (roles.length === 0) {
    return [];
  }

  const places = roles.map(({ isCurrent, kind, placeName }) => ({ isCurrent, kind, placeName }));

  const keys = await askForBrands(tx, { places, source: "cv", userId });

  return tx
    .insert(tables.profileRoles)
    .values(roles.map((role, index) => ({ ...role, isShown, lookupKey: keys[index], userId })))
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

type PlacedProject = { placeName: string | null; title: string };

const toProjectKey = ({ placeName, title }: PlacedProject) => toKey(title, placeName);

/** Two places can each have a project of one name. One that doesn't say where could be either, so it's no other. */
function isSameProject(project: PlacedProject, other: PlacedProject): boolean {
  return (
    toKey(project.title) === toKey(other.title) &&
    (project.placeName === null ||
      other.placeName === null ||
      toKey(project.placeName) === toKey(other.placeName))
  );
}

async function addProjects({
  isShown,
  page,
  reading,
  roles,
  tx,
  userId,
}: Writer & { reading: CvReading; roles: { id: string; placeName: string }[] }) {
  const known = page.projects.map(({ roleId, title }) => ({
    placeName: page.profileRoles.find(({ id }) => id === roleId)?.placeName ?? null,
    title,
  }));

  const projects = onlyNew({
    items: reading.projects.filter((item) => !known.some((other) => isSameProject(item, other))),
    keyOf: toProjectKey,
    known: known.map((project) => toProjectKey(project)),
    section: "projects",
  });

  if (projects.length === 0) {
    return 0;
  }

  const findRole = (placeName: string) => {
    const key = toKey(placeName);
    return [...roles, ...page.profileRoles].find((role) => toKey(role.placeName) === key);
  };

  const rows = projects.map(({ line, placeName, title, url }) => ({
    isShown,
    line,
    roleId: placeName ? findRole(placeName)?.id : null,
    title,
    url,
  }));

  const placed = await withPositions({ rows, section: "projects", tx, userId });
  await tx.insert(tables.projects).values(placed);
  return rows.length;
}

async function addSkills({ isShown, page, reading, tx, userId }: Writer & { reading: CvReading }) {
  const names = [...page.profileSkills, ...page.certificates.map(({ title }) => ({ name: title }))];

  const skills = onlyNew({
    items: reading.skills,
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

/** Its case and punctuation tell one address from another, and a last slash doesn't. */
const toLinkKey = (url: string) => url.replace(/\/$/u, "");

async function addLinks({ isShown, page, reading, tx, userId }: Writer & { reading: CvReading }) {
  const links = onlyNew({
    items: reading.links,
    keyOf: toLinkKey,
    known: page.profileLinks.map(({ url }) => toLinkKey(url)),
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

    const writer = {
      isShown: !page.profile?.publishedAt,
      page,
      reading: fitToPage(reading),
      tx,
      userId,
    };

    const roles = await addRoles(writer);
    const projects = await addProjects({ ...writer, roles });
    const skills = await addSkills(writer);
    const links = await addLinks(writer);
    await settlePageMission(tx, { userId });

    return { links, projects, roles: roles.length, skills };
  });
}
