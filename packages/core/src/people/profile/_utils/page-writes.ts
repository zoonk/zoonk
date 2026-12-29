import { type Filter, type TransactionClient, sql, tables } from "@zoonk/db";
import { type PageSection } from "../inputs";
import { PAGE_ROW_LIMITS } from "../page-limits";

export const SECTION_TABLES = {
  interests: tables.interests,
  links: tables.profileLinks,
  projects: tables.projects,
  roles: tables.profileRoles,
  skills: tables.profileSkills,
} as const;

/** Whether saving `next` over `row` would change anything. Every value here is a column of its own. */
export function differs<Row extends object>(row: Row, next: Partial<Row>): boolean {
  return Object.entries(next).some(([key, value]) => Reflect.get(row, key) !== value);
}

/** How many someone has of these, under their lock. */
export async function hasRoom(
  tx: TransactionClient,
  { section, userId }: { section: PageSection; userId: string },
): Promise<boolean> {
  const table = SECTION_TABLES[section];
  const count = await tx.$count(table, sql`${table.userId} = ${userId}`);
  return count < PAGE_ROW_LIMITS[section];
}

export type OrderedSection = Exclude<PageSection, "roles">;

/** After everything that's there. */
export async function findNextPosition(
  tx: TransactionClient,
  { section, userId }: { section: OrderedSection; userId: string },
): Promise<number> {
  const table = SECTION_TABLES[section];

  const [last] = await tx
    .select({ position: sql<number>`COALESCE(MAX(${table.position}) + 1, 0)::int` })
    .from(table)
    .where(sql`${table.userId} = ${userId}`);

  return last?.position ?? 0;
}

/** What a write to one row decides: what it says, or whether others see it. */
export function wordsAbout(id: string): string {
  return `${id}:words`;
}

export function shownAbout(id: string): string {
  return `${id}:shown`;
}

export type OwnedRow = { id: string; userId: string };

export function ownedRow({ id, userId }: OwnedRow) {
  return { id, userId } satisfies Filter<"projects">;
}
