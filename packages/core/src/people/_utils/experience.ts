import { normalizeString } from "@zoonk/utils/string";
import { getMarkColor } from "../../brands/logo/mark-color";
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

/** Only a company that runs its page confirms a job or proves a domain. */
export function isOpenCompany(company: Company | null): company is Company {
  const site = company?.brandSite;
  return Boolean(site?.claimedAt && !site.removedAt && site.state === "ready");
}

export function toLinkedBrand({
  organization,
  refusedOrganizationIds,
}: Pick<RoleRow, "organization" | "refusedOrganizationIds">): ProfileBrand | null {
  if (!organization || refusedOrganizationIds.includes(organization.id)) {
    return null;
  }

  const { brandSite, logo, logoColor, name, slug } = organization;
  return { color: getMarkColor({ brandSite, logoColor }), logo, name, slug };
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

function getPlaceKey(role: RoleRow): string {
  return toLinkedBrand(role)
    ? `${role.kind}:brand:${role.organizationId}`
    : `${role.kind}:name:${normalizeString(role.placeName)}`;
}

/**
 * One line of time, with jobs that follow each other at one company under its name once. A company
 * they came back to is there again, so the years never run backwards.
 */
export function groupByPlace(roles: readonly RoleRow[]): RoleRow[][] {
  const sorted = sortRoles(roles);

  const starts = sorted.flatMap((role, index) => {
    const later = sorted[index - 1];
    return later && getPlaceKey(later) === getPlaceKey(role) ? [] : [index];
  });

  return starts.map((start, index) => sorted.slice(start, starts[index + 1]));
}

export function toPlace(roles: readonly RoleRow[]) {
  const [first] = roles;
  const brand = roles.map((role) => toLinkedBrand(role)).find((found) => found !== null) ?? null;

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
  const brand = toLinkedBrand(role);
  return { brand, placeName: brand?.name ?? role.placeName, title: role.title };
}

/** The job they have now, or else what they study now. */
export function findNow(roles: readonly RoleRow[]): ProfileHeadline | null {
  const current = sortRoles(roles).filter(({ isCurrent }) => isCurrent);
  const role = current.find(({ kind }) => kind === "work") ?? current[0];
  return role ? toHeadline(role) : null;
}
