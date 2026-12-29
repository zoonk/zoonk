import "server-only";
import { getActiveSubscriptionQuery } from "@zoonk/auth/active-subscription";
import { isUsernameSyntaxValid, normalizeUsername } from "@zoonk/auth/username-rules";
import { type Filter, db } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { cacheTag, io } from "next/cache";
import { getPersonCacheTag, getPersonNameCacheTag, siteTag } from "../../../cache/tags";
import { groupByPlace, toHeadline, toPlace, toRole } from "../../_utils/experience";
import {
  IS_PUBLIC_PERSON,
  type PageRows,
  readInterestProducts,
  readPageRows,
} from "../../_utils/page-rows";
import { toBelt, toInterest, toLink, toProject } from "../../_utils/person-parts";
import { toPersonSummary } from "../../_utils/person-summary";
import {
  type SkillRow,
  findSkillWork,
  getSkillTopics,
  toSkill,
  toSkillWork,
} from "../../_utils/skills";
import { findPersonAddresses } from "../../addresses/find-person-addresses";
import {
  type PersonSummary,
  type PublicPerson,
  type PublicProject,
  type PublicSkill,
} from "../contract";

export type PublicPage = {
  person: PublicPerson;
  projects: PublicProject[];
  skills: PublicSkill[];
  userId: string;
};

/** Others see a test only once its owner chose to show it. */
function toPublicSkill({ page, skill }: { page: PageRows; skill: SkillRow }) {
  const { certificate, id, name, showsTest } = skill;
  const facts = toSkill({ certificate, id, name, tests: page.skillTests });
  return showsTest ? facts : { ...facts, test: null };
}

function toContact(contact: string | null): string | null {
  return contact?.includes("@") && !contact.startsWith("https://") ? `mailto:${contact}` : contact;
}

/** Whether they subscribe, from their own payments: what a company pays for gives no address. */
async function hasPlus(userId: string): Promise<boolean> {
  await io();

  const subscription = await db.query.subscriptions.findFirst(
    getActiveSubscriptionQuery({ now: new Date(), userId }),
  );

  return subscription !== undefined;
}

function toProjects({ page, person }: { page: PageRows; person: PersonSummary }): PublicProject[] {
  return page.projects.map((project) => ({
    ...toProject(project),
    about: project.about,
    link: project.url ? toLink(project.url) : null,
    person,
    skills: page.profileSkills
      .filter(({ uses }) => uses.some(({ projectId }) => projectId === project.id))
      .map((skill) => toPublicSkill({ page, skill })),
  }));
}

function toSkills({ page, person }: { page: PageRows; person: PersonSummary }): PublicSkill[] {
  return page.profileSkills.map((skill) => {
    const work = findSkillWork({ page, skill });

    return {
      ...toPublicSkill({ page, skill }),
      person,
      projects: work.projects.map((project) => toProject(project)),
      roles: work.roles.map((role) => toHeadline(role)),
      topics: getSkillTopics(skill.certificate),
    };
  });
}

async function toPublicPage(page: PageRows): Promise<PublicPage | null> {
  const { id: userId, profile, username } = page;

  if (!profile || !username) {
    return null;
  }

  const [products, isSubscriber] = await Promise.all([readInterestProducts(page), hasPlus(userId)]);
  const { siteState, ...addresses } = await findPersonAddresses({ isSubscriber, userId, username });
  const site = siteState === "ready" ? addresses.site : null;
  const person = toPersonSummary({ ...page, profile, username });

  return {
    person: {
      ...person,
      addresses: { page: addresses.page, site },
      belt: profile.showsBelt ? toBelt(page.progress) : null,
      contact: site ? toContact(profile.contact) : null,
      experience: groupByPlace(page.profileRoles).map((roles) => ({
        ...toPlace(roles),
        roles: roles.map((role) => toRole({ projects: page.projects, role })),
      })),
      interests: page.interests.map((interest) => toInterest({ interest, products })),
      isSearchable: profile.isSearchable,
      language: profile.language ?? DEFAULT_LOCALE,
      links: page.profileLinks.map(({ url }) => toLink(url)),
      place: profile.showsPlace ? profile.place : null,
      projects: page.projects.map((project) => toProject(project)),
      skills: page.profileSkills.map((skill) => ({
        ...toPublicSkill({ page, skill }),
        ...toSkillWork(findSkillWork({ page, skill })),
      })),
    },
    projects: toProjects({ page, person }),
    skills: toSkills({ page, person }),
    userId,
  };
}

/** Inside a cached read: it's tagged with whose page it is. */
export async function findPublicPage(where: Filter<"users">): Promise<PublicPage | null> {
  const page = await readPageRows({ rows: "shown", where: { AND: [IS_PUBLIC_PERSON, where] } });

  if (page) {
    const companies = [
      ...page.profileRoles.map(({ organizationId }) => organizationId),
      ...page.interests.map(({ product }) => product?.organizationId),
    ].filter((id) => typeof id === "string");

    cacheTag(getPersonCacheTag(page.id), ...new Set(companies.map((id) => siteTag(id))));
  }

  return page && toPublicPage(page);
}

async function readPublicPage(username: string): Promise<PublicPage | null> {
  "use cache";
  cacheTag(getPersonNameCacheTag(username));
  return findPublicPage({ username });
}

/**
 * The one read of somebody else's page. Null while it's private or taken down, for a banned or closed
 * account, and for a name nobody has. It knows no reader, so whoever shows it to someone signed in
 * asks `isHiddenFrom` too.
 */
export async function loadPublicPage(username: string): Promise<PublicPage | null> {
  return isUsernameSyntaxValid(username) ? readPublicPage(normalizeUsername(username)) : null;
}
