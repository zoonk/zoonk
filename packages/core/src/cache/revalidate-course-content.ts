import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { MAIN_URL } from "@zoonk/utils/url";
import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { COURSE_CACHE_SECRET_HEADER, isSentWithCourses } from "./course-content-tags";
import { isSiteTag } from "./tags";

const NOTIFICATION_TIMEOUT_MS = 30_000;
const NOTIFYING_APPS = new Set(["admin", "api", "main", "schools", "sites", "teams"]);
const pendingTags = new AsyncLocalStorage<Set<string>>();

export type CourseContentWrite<T> = { tags: string[]; value: T };

/** A durable write returns its invalidations so delivery can retry without repeating the write. */
export async function collectCourseContentTags<T>(
  write: () => Promise<T>,
): Promise<CourseContentWrite<T>> {
  const tags = new Set<string>();
  const value = await pendingTags.run(tags, write);
  return { tags: [...tags], value };
}

/** Invalidate locally after commit and notify the other apps after the response. */
export function revalidateCourseContent(tags: readonly string[]): void {
  const unique = [...new Set(tags)];

  unique.forEach((tag) => {
    revalidateTag(tag, { expire: 0 });
  });

  if (
    !NOTIFYING_APPS.has(process.env.ZOONK_APP ?? "") ||
    (process.env.ZOONK_APP === "main" &&
      !process.env.PEOPLE_APP_URL &&
      !process.env.SCHOOLS_APP_URL &&
      !process.env.SITES_APP_URL &&
      !process.env.TEAMS_APP_URL)
  ) {
    return;
  }

  const contentTags = unique.filter((tag) => isSentWithCourses(tag));

  if (contentTags.length === 0) {
    return;
  }

  const pending = pendingTags.getStore();

  if (pending) {
    contentTags.forEach((tag) => pending.add(tag));
    return;
  }

  after(() => notifyCourseContent(contentTags));
}

export async function notifyCourseContent(tags: readonly string[]): Promise<void> {
  const current = process.env.ZOONK_APP;

  const {
    PEOPLE_APP_URL: peopleUrl,
    SCHOOLS_APP_URL: schoolsUrl,
    SITES_APP_URL: sitesUrl,
    TEAMS_APP_URL: teamsUrl,
  } = process.env;

  const ownAccess = await getApiDeploymentHeaders();
  // A person's page names companies and their products, and nothing of a course's.
  const companyTags = tags.filter((tag) => isSiteTag(tag));

  await Promise.all([
    current !== "main" && notify({ access: mainAccess(), app: "Main", tags, url: MAIN_URL }),
    // The Schools, Sites and Teams projects trust these apps' own deployments, so they need no shared bypass.
    current !== "sites" &&
      sitesUrl &&
      notify({ access: ownAccess, app: "Sites", tags, url: sitesUrl }),
    current !== "schools" &&
      schoolsUrl &&
      notify({ access: ownAccess, app: "Schools", tags, url: schoolsUrl }),
    current !== "teams" &&
      teamsUrl &&
      notify({ access: ownAccess, app: "Teams", tags, url: teamsUrl }),
    peopleUrl &&
      companyTags.length > 0 &&
      notify({ access: ownAccess, app: "People", tags: companyTags, url: peopleUrl }),
  ]);
}

/** Throws unless every other app that shows people's pages dropped these, and its copies of `pictures`. */
export async function notifyPersonTags(drop: {
  pictures?: readonly string[];
  tags: readonly string[];
}): Promise<void> {
  const peopleUrl = process.env.PEOPLE_APP_URL;
  const ownAccess = await getApiDeploymentHeaders();

  await Promise.all([
    process.env.ZOONK_APP !== "main" &&
      notify({ ...drop, access: mainAccess(), app: "Main", url: MAIN_URL }),
    // The People project trusts these apps' own deployments, as Sites does.
    peopleUrl && notify({ ...drop, access: ownAccess, app: "People", url: peopleUrl }),
  ]);
}

function mainAccess(): Record<string, string> {
  const bypass = process.env.MAIN_CACHE_BYPASS_SECRET;
  return bypass ? { "x-vercel-protection-bypass": bypass } : {};
}

async function notify({
  access,
  app,
  pictures,
  tags,
  url,
}: {
  access: Record<string, string>;
  app: string;
  pictures?: readonly string[];
  tags: readonly string[];
  url: string;
}) {
  const secret = process.env.APP_CACHE_SECRET;

  if (!secret) {
    throw new Error("APP_CACHE_SECRET is missing");
  }

  const response = await fetch(new URL("/api/cache/tags", url), {
    body: JSON.stringify({ pictures, tags }),
    cache: "no-store",
    headers: {
      [COURSE_CACHE_SECRET_HEADER]: secret,
      "content-type": "application/json",
      ...access,
    },
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(NOTIFICATION_TIMEOUT_MS),
  });

  await response.body?.cancel();

  if (!response.ok) {
    throw new Error(`${app} cache notification returned ${response.status}`);
  }
}
