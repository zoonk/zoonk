import { normalizeString } from "@zoonk/utils/string";
import { ROLE_PROJECTS } from "../profile/page-limits";
import {
  type ProfileBrand,
  type ProfileDate,
  type ProfileHeadline,
  type ProjectPicture,
} from "../public/contract";
import { type PageRows } from "./page-rows";

export type RoleRow = PageRows["profileRoles"][number];
type ProjectRow = PageRows["projects"][number];

type Company = Pick<
  NonNullable<RoleRow["organization"]>,
  "brandSite" | "domain" | "kind" | "logo" | "name" | "slug"
>;

const MONTHS = 12;
const ONGOING = Number.POSITIVE_INFINITY;

/** Only a company that runs its page can say who works there, or give a domain to prove it with. */
export function isOpenCompany(company: Company | null): company is Company {
  const site = company?.brandSite;
  return Boolean(site?.claimedAt && !site.removedAt && site.state === "ready");
}

/** Others see a company's name and logo as its own only once an email or its team proved the job. */
export function toProvedBrand({
  confirmedAt,
  emailProvedAt,
  organization,
}: Pick<RoleRow, "confirmedAt" | "emailProvedAt" | "organization">): ProfileBrand | null {
  if (!isOpenCompany(organization) || (!confirmedAt && !emailProvedAt)) {
    return null;
  }

  const { brandSite, logo, name, slug } = organization;
  return { color: brandSite?.color ?? null, logo, name, slug };
}

function toDate(year: number | null, month: number | null): ProfileDate | null {
  return year === null ? null : { month, year };
}

export function getRoleDates(role: RoleRow) {
  return {
    ended: toDate(role.endedYear, role.endedMonth),
    started: toDate(role.startedYear, role.startedMonth),
  };
}

/** Without a month, a start counts as the year's first and an end as its last. */
function toOrder(date: ProfileDate | null, missing: number): number {
  return date ? date.year * MONTHS + (date.month ?? missing) : 0;
}

/** What goes on comes first, then what ended last, then what started last. */
function compareRoles(one: RoleRow, other: RoleRow): number {
  const [dates, others] = [getRoleDates(one), getRoleDates(other)];
  const started = [toOrder(dates.started, 1), toOrder(others.started, 1)] as const;

  const ended = [
    one.isCurrent ? ONGOING : toOrder(dates.ended, MONTHS) || started[0],
    other.isCurrent ? ONGOING : toOrder(others.ended, MONTHS) || started[1],
  ] as const;

  if (ended[0] !== ended[1]) {
    return ended[0] > ended[1] ? -1 : 1;
  }

  return started[1] - started[0] || one.id.localeCompare(other.id);
}

export function sortRoles(roles: readonly RoleRow[]): RoleRow[] {
  return roles.toSorted(compareRoles);
}

/** Every job at one company, or time at one school, under its name once. */
export function groupByPlace(roles: readonly RoleRow[]): RoleRow[][] {
  const places = Map.groupBy(
    sortRoles(roles),
    ({ kind, organizationId, placeName }) =>
      `${kind}:${organizationId ?? normalizeString(placeName)}`,
  );

  return [...places.values()];
}

export function toPlace(roles: readonly RoleRow[]) {
  const [first] = roles;
  const brand = roles.map((role) => toProvedBrand(role)).find((found) => found !== null) ?? null;

  return { brand, kind: first?.kind ?? "work", name: brand?.name ?? first?.placeName ?? "" };
}

function toPicture({ id, imageUrl, title }: ProjectRow): ProjectPicture[] {
  return imageUrl ? [{ id, imageUrl, title }] : [];
}

export function toPictures(projects: readonly ProjectRow[]): ProjectPicture[] {
  return projects.flatMap((project) => toPicture(project));
}

/** `projects` are the ones the reader may see. */
export function toRole({ projects, role }: { projects: readonly ProjectRow[]; role: RoleRow }) {
  const made = projects.filter(({ roleId }) => roleId === role.id);

  return {
    ...getRoleDates(role),
    id: role.id,
    isConfirmed: isOpenCompany(role.organization) && role.confirmedAt !== null,
    isCurrent: role.isCurrent,
    line: role.line,
    projects: toPictures(made).slice(0, ROLE_PROJECTS),
    title: role.title,
  };
}

export function toHeadline(role: RoleRow): ProfileHeadline {
  const brand = toProvedBrand(role);
  return { brand, placeName: brand?.name ?? role.placeName, title: role.title };
}

/** The job they have now, or else what they study now. */
export function findNow(roles: readonly RoleRow[]): ProfileHeadline | null {
  const current = sortRoles(roles).filter(({ isCurrent }) => isCurrent);
  const role = current.find(({ kind }) => kind === "work") ?? current[0];
  return role ? toHeadline(role) : null;
}
