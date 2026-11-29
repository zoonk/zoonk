import { OWN_FILES_WEB_PATH, getPrivateBlobPathname, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { isUuid } from "@zoonk/utils/uuid";

export function toMindMapSrc(url: string): string {
  return toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url });
}

/** `download` only works on main's own origin, so a public file asks the CDN with `?download=1`. */
export function toMindMapDownloadHref(url: string): string {
  return getPrivateBlobPathname(url) ? toMindMapSrc(url) : `${url}?download=1`;
}

export function toMindMapFileName(title: string): string {
  const words = title
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu);

  return `${(words ?? ["mind-map"]).join("-")}.webp`;
}

export const MIND_MAP_TABS = ["chapters", "lessons", "saved"] as const;

export type MindMapTab = (typeof MIND_MAP_TABS)[number];

export function readMindMapTab(value: unknown): MindMapTab | null {
  return MIND_MAP_TABS.find((tab) => tab === value) ?? null;
}

export function buildMindMapsHref({ page, tab }: { page: string; tab: MindMapTab }): string {
  return `${page}?${new URLSearchParams({ tab }).toString()}`;
}

/** Mind maps opened from a subject: the page lands on that subject's maps, unfolded. */
export function buildSubjectMindMapsHref({
  page,
  subject,
}: {
  page: string;
  subject: string;
}): string {
  return `${page}?${new URLSearchParams({ subject }).toString()}`;
}

/** The map a deck opens on: a chapter's map, or one of its lesson maps. */
export type MindMapPlace = { chapterId: string; lessonId?: string | null };

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** The map an address names, as `buildStudyHref` and a review block's deck write it. */
export function readMindMapPlace(
  query: Record<string, string | string[] | undefined>,
): MindMapPlace | null {
  const chapterId = firstValue(query.at);
  const lessonId = firstValue(query.lesson);

  if (!chapterId || !isUuid(chapterId)) {
    return null;
  }

  return { chapterId, lessonId: lessonId && isUuid(lessonId) ? lessonId : null };
}

/** Writes the map the learner is on into an address, keeping its other parameters. */
export function withMindMapPlace({ address, place }: { address: URL; place: MindMapPlace }): URL {
  const next = new URL(address);
  next.searchParams.set("at", place.chapterId);

  if (place.lessonId) {
    next.searchParams.set("lesson", place.lessonId);
  } else {
    next.searchParams.delete("lesson");
  }

  return next;
}

export function buildStudyHref({
  place,
  study,
  view,
}: {
  place?: MindMapPlace | null;
  study: string;
  view: MindMapTab;
}): string {
  const params = new URLSearchParams([
    ["view", view],
    ...(place ? [["at", place.chapterId]] : []),
    ...(place?.lessonId ? [["lesson", place.lessonId]] : []),
  ]);

  return `${study}?${params.toString()}`;
}
