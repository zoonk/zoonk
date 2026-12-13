import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { MAIN_URL } from "@zoonk/utils/url";
import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { COURSE_CACHE_SECRET_HEADER, isCourseContentTag } from "./course-content-tags";

const NOTIFICATION_TIMEOUT_MS = 30_000;
const NOTIFYING_APPS = new Set(["admin", "api"]);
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

/**
 * Call after the write commits: Main would keep content it re-read before then for days. Main's
 * notice goes out once the response is sent, so a slow or unreachable Main never delays or fails
 * the write; a lost notice lasts until the day-long read expires.
 */
export function revalidateCourseContent(tags: readonly string[]): void {
  const unique = [...new Set(tags)];

  unique.forEach((tag) => {
    revalidateTag(tag, { expire: 0 });
  });

  if (!NOTIFYING_APPS.has(process.env.ZOONK_APP ?? "")) {
    return;
  }

  const contentTags = unique.filter((tag) => isCourseContentTag(tag));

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
  const secret = process.env.APP_CACHE_SECRET;

  if (!secret) {
    throw new Error("APP_CACHE_SECRET is missing");
  }

  const response = await fetch(new URL("/api/cache/tags", MAIN_URL), {
    body: JSON.stringify({ tags }),
    cache: "no-store",
    headers: {
      [COURSE_CACHE_SECRET_HEADER]: secret,
      "content-type": "application/json",
      ...(process.env.MAIN_CACHE_BYPASS_SECRET && {
        "x-vercel-protection-bypass": process.env.MAIN_CACHE_BYPASS_SECRET,
      }),
    },
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(NOTIFICATION_TIMEOUT_MS),
  });

  await response.body?.cancel();

  if (!response.ok) {
    throw new Error(`Main cache notification returned ${response.status}`);
  }
}
