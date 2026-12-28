import { db } from "@zoonk/db";
import { byCreation } from "./account-export-sections";

const NAMED = { columns: { name: true, username: true } } as const;
const OWN = { userId: false } as const;

/** Their page as they wrote it, shown or not, and what they did about other people's. */
export async function loadPageExport(userId: string) {
  const [top, links, roles, projects, skills, interests, pastUsernames, blocked, reports] =
    await Promise.all([
      db.query.profiles.findFirst({
        columns: { ...OWN, cvRunId: false, missionEndedAt: false },
        where: { userId },
      }),
      db.query.profileLinks.findMany({
        columns: OWN,
        orderBy: { position: "asc" },
        where: { userId },
      }),
      db.query.profileRoles.findMany({
        columns: { ...OWN, confirmedById: false, refusedOrganizationIds: false },
        orderBy: byCreation,
        where: { userId },
        with: { organization: { columns: { name: true, slug: true } } },
      }),
      db.query.projects.findMany({ columns: OWN, orderBy: { position: "asc" }, where: { userId } }),
      db.query.profileSkills.findMany({
        columns: OWN,
        orderBy: { position: "asc" },
        where: { userId },
        with: { uses: { columns: { projectId: true, roleId: true } } },
      }),
      db.query.interests.findMany({
        columns: OWN,
        orderBy: { position: "asc" },
        where: { userId },
      }),
      db.query.pastUsernames.findMany({
        columns: { createdAt: true, username: true },
        orderBy: { createdAt: "asc" },
        where: { userId },
      }),
      db.query.blocks.findMany({
        columns: { createdAt: true },
        orderBy: { createdAt: "asc" },
        where: { userId },
        with: { blocked: NAMED },
      }),
      db.query.reports.findMany({
        columns: { createdAt: true, reason: true, words: true },
        orderBy: byCreation,
        where: { reporterId: userId },
        with: {
          organization: { columns: { name: true, slug: true } },
          person: NAMED,
          project: { columns: { title: true } },
        },
      }),
    ]);

  return {
    blocked,
    interests,
    links,
    pastUsernames,
    projects,
    reports,
    roles,
    skills,
    top: top ?? null,
  };
}
