import "server-only";
import { type Certificate, type Profile, db, desc } from "@zoonk/db";
import { getRequestInstant } from "../../../learner/facts/request-instant";
import { readActiveSubscription } from "../../../learner/facts/subscription";
import {
  type RoleRow,
  findNow,
  groupByPlace,
  isOpenCompany,
  toPlace,
  toRole,
} from "../../_utils/experience";
import { type PageRows, readInterestProducts, readPageRows } from "../../_utils/page-rows";
import { toBelt, toInterest, toLink, toProject } from "../../_utils/person-parts";
import { type SkillRow, findSkillWork, toSkill, toSkillWork } from "../../_utils/skills";
import { isGooglePicture, isUploadedPicture } from "../../_utils/uploaded-picture";
import { findPersonAddresses } from "../../addresses/find-person-addresses";
import { readAge } from "../../publish/adult-day";
import { type OwnPage } from "../contract";

const DAY_LENGTH = 10;

function toOwnRole({ page, role }: { page: PageRows; role: RoleRow }) {
  return {
    ...toRole({ projects: page.projects, role }),
    companyDomain:
      role.kind === "work" && isOpenCompany(role.organization) ? role.organization.domain : null,
    isEmailProved: isOpenCompany(role.organization) && role.emailProvedAt !== null,
    isFindingBrand: role.lookupKey !== null,
    isShown: role.isShown,
    organizationId: role.organizationId,
    placeName: role.placeName,
  };
}

function toOwnProject({
  page,
  project,
}: {
  page: PageRows;
  project: PageRows["projects"][number];
}) {
  const { about, id, isShown, roleId, url } = project;

  return {
    ...toProject(project),
    about,
    isShown,
    roleId,
    skillIds: page.profileSkills
      .filter(({ uses }) => uses.some(({ projectId }) => projectId === id))
      .map((skill) => skill.id),
    url,
  };
}

function toOwnSkill({ page, skill }: { page: PageRows; skill: SkillRow }) {
  const { certificate, id, isShown, name, showsTest } = skill;
  const work = findSkillWork({ page, skill });
  const facts = toSkill({ certificate, id, name, tests: page.skillTests });

  return {
    ...facts,
    ...toSkillWork(work),
    isShown,
    isTestShown: isShown && showsTest && facts.test !== null,
    isTyped: certificate === null,
    projectIds: work.projects.map((project) => project.id),
    roleIds: work.roles.map((role) => role.id),
  };
}

/** Something they learned here and never chose to show. Its row, once there's one, has the same id. */
function toUnchosenSkill({ certificate, page }: { certificate: Certificate; page: PageRows }) {
  return {
    ...toSkill({ certificate, id: certificate.id, name: null, tests: page.skillTests }),
    brands: [],
    isShown: false,
    isTestShown: false,
    isTyped: false,
    pictures: [],
    projectIds: [],
    roleIds: [],
  };
}

async function getAddresses({
  isSubscriber,
  userId,
  username,
}: {
  isSubscriber: boolean;
  userId: string;
  username: string | null;
}): Promise<OwnPage["addresses"]> {
  if (!username) {
    return null;
  }

  const { page, site, siteState } = await findPersonAddresses({ isSubscriber, userId, username });
  return { page, site, siteState };
}

function getState(profile: Profile | null) {
  if (profile?.removedAt) {
    return "removed";
  }

  return profile?.publishedAt ? "public" : "private";
}

function getPhotoState({
  id,
  image,
  isPublic,
  showsPhoto,
}: Pick<PageRows, "id" | "image"> & { isPublic: boolean; showsPhoto: boolean }) {
  const isOurs = isUploadedPicture(image, id);

  if (!isOurs && !isGooglePicture(image)) {
    return "needsUpload";
  }

  // On a public page, others see Google's only once it's copied.
  return showsPhoto && (isOurs || !isPublic) ? "shown" : "hidden";
}

/** Whether staff still have the owner's request to look again at the page they took down. */
async function hasOpenReview({ profile, userId }: { profile: Profile | null; userId: string }) {
  if (!profile?.removedAt) {
    return false;
  }

  const request = await db.query.reports.findFirst({
    columns: { id: true },
    where: { personId: userId, reporterId: userId, resolvedAt: { isNull: true } },
  });

  return request !== undefined;
}

/** What someone's page says when they never wrote on it. */
const EMPTY = {
  adultOn: null,
  contact: null,
  cvRunId: null,
  isSearchable: true,
  line: null,
  place: null,
  removedReason: null,
  showsBelt: true,
  showsPhoto: true,
  showsPlace: true,
} satisfies Partial<Profile>;

/** Everything on one's own page. `userId` is the session's. */
export async function loadOwnPage(userId: string): Promise<OwnPage> {
  const [page, certificates, subscription] = await Promise.all([
    readPageRows({ rows: "all", where: { id: userId } }),
    db.query.certificates.findMany({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { userId },
    }),
    readActiveSubscription(userId),
  ]);

  if (!page) {
    throw new Error("A signed-in account has no row");
  }

  const [addresses, now, products, isReviewAsked] = await Promise.all([
    getAddresses({ isSubscriber: subscription !== null, userId, username: page.username }),
    getRequestInstant(),
    readInterestProducts(page),
    hasOpenReview({ profile: page.profile, userId }),
  ]);

  const profile = page.profile ?? EMPTY;
  const age = readAge({ saved: profile.adultOn, today: now });
  const chosen = new Set(page.profileSkills.map(({ certificateId }) => certificateId));

  return {
    addresses,
    adultOn: age.adultOn?.toISOString().slice(0, DAY_LENGTH) ?? null,
    ageNeeded: age.needs,
    belt: toBelt(page.progress),
    contact: profile.contact,
    cvGenerationId: profile.cvRunId,
    experience: groupByPlace(page.profileRoles).map((roles) => ({
      ...toPlace(roles),
      roles: roles.map((role) => toOwnRole({ page, role })),
    })),
    interests: page.interests.map((interest) => ({
      ...toInterest({ interest, products }),
      isOnProductPage: interest.onProductPage,
      isShown: interest.isShown,
      productId: interest.productId,
    })),
    isReviewAsked,
    isSearchable: profile.isSearchable,
    line: profile.line,
    links: page.profileLinks.map(({ id, isShown, url }) => ({ ...toLink(url), id, isShown })),
    name: page.name,
    // As others read it: it's also over the code they hold up for somebody to scan.
    now: findNow(page.profileRoles.filter(({ isShown }) => isShown)),
    photoState: getPhotoState({
      id: page.id,
      image: page.image,
      isPublic: Boolean(page.profile?.publishedAt),
      showsPhoto: profile.showsPhoto,
    }),
    photoUrl: page.image,
    place: profile.place,
    projects: page.projects.map((project) => toOwnProject({ page, project })),
    removedReason: profile.removedReason,
    showsBelt: profile.showsBelt,
    showsPlace: profile.showsPlace,
    skills: [
      ...page.profileSkills.map((skill) => toOwnSkill({ page, skill })),
      ...certificates
        .filter(({ id }) => !chosen.has(id))
        .map((certificate) => toUnchosenSkill({ certificate, page })),
    ],
    state: getState(page.profile),
    username: page.username,
  };
}
