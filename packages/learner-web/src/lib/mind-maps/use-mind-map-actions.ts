"use client";

import { type ChapterLessonMapsView } from "@zoonk/core/mind-maps/lesson-maps-contract";
import {
  type ChapterMindMapView,
  type GoalMindMapGenerations,
  type GoalMindMapsView,
  type MindMapStatus,
  type SaveMindMapInput,
} from "@zoonk/core/mind-maps/mind-map-contract";
import { type MindMapLimit } from "@zoonk/learn/_components/help-limit-notice";
import {
  type MindMapActions,
  type MindMapLibraryActions,
  type MindMapRequestOutcome,
} from "@zoonk/learn/mind-maps/mind-map-actions";
import { type MindMapReaderActions } from "@zoonk/player/mind-maps/mind-map-reader";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { useMemo } from "react";
import { getFromBrowser, postFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";

const HTTP_UNPROCESSABLE = 422;

const LIMIT_RESOURCES = [
  "aiSpend",
  "chapterLessons",
  "generatedLessons",
  "lessonStart",
  "mindMap",
] as const;

function goalPath(goalId: string) {
  return `/v1/goals/${encodeURIComponent(goalId)}` as const;
}

function chapterPath({ chapterId, goalId }: { chapterId: string; goalId: string }) {
  return `${goalPath(goalId)}/chapters/${encodeURIComponent(chapterId)}/mind-map` as const;
}

function getError(body: unknown) {
  return isJsonObject(body) && isJsonObject(body.error) ? body.error : null;
}

function readLimitResource(body: unknown): MindMapLimit["resource"] {
  const details = getError(body)?.details;
  const resource = getString(isJsonObject(details) ? details.limit : null, "resource");
  return LIMIT_RESOURCES.find((candidate) => candidate === resource);
}

async function requestMindMap(target: {
  chapterId: string;
  goalId: string;
}): Promise<MindMapRequestOutcome> {
  const response = await postFromBrowser({ path: `${chapterPath(target)}/generations` });

  if (!response) {
    return { status: "failed" };
  }

  const body: unknown = await response.json().catch(() => null);

  const limit = readRefusedLimit({ body, status: response.status });

  if (limit) {
    return { limit: { ...limit, resource: readLimitResource(body) }, status: "refused" };
  }

  if (response.status === HTTP_UNPROCESSABLE) {
    return { status: "unavailable" };
  }

  const status = response.ok ? getString(body, "status") : null;

  if (status === "ready" || status === "writingLessons" || status === "drawing") {
    return { status };
  }

  return { status: "failed" };
}

/** The answers' checks load with a request, so a page that only links to a map doesn't carry them. */
function loadMindMapContract() {
  return safeAsync(() => import("@zoonk/core/mind-maps/mind-map-contract"));
}

type MindMapContract = NonNullable<Awaited<ReturnType<typeof loadMindMapContract>>["data"]>;

async function readChecked<Answer>({
  read,
  request,
}: {
  read: (contract: MindMapContract, json: unknown) => Answer | undefined;
  request: () => Promise<Response | null>;
}): Promise<Answer | null> {
  const contract = loadMindMapContract();
  const response = await request();

  if (!response?.ok) {
    return null;
  }

  const json: unknown = await response.json().catch(() => null);
  const { data: loaded } = await contract;
  return (loaded && read(loaded, json)) ?? null;
}

function readMindMap(target: {
  chapterId: string;
  goalId: string;
}): Promise<ChapterMindMapView | null> {
  return readChecked({
    read: (contract, json) => contract.chapterMindMapSchema.safeParse(json).data,
    request: () => getFromBrowser(chapterPath(target)),
  });
}

function readMindMapStatus(target: {
  chapterId: string;
  goalId: string;
}): Promise<MindMapStatus | null> {
  return readChecked({
    read: (contract, json) => contract.chapterMindMapStatusSchema.safeParse(json).data?.status,
    request: () => getFromBrowser(`${chapterPath(target)}/status`),
  });
}

function listMindMaps(goalId: string): Promise<GoalMindMapsView | null> {
  return readChecked({
    read: (contract, json) => contract.goalMindMapsSchema.safeParse(json).data,
    request: () => getFromBrowser(`${goalPath(goalId)}/mind-maps`),
  });
}

function requestAllMindMaps(goalId: string): Promise<GoalMindMapGenerations | null> {
  return readChecked({
    read: (contract, json) => contract.goalMindMapGenerationsSchema.safeParse(json).data,
    request: () => postFromBrowser({ path: `${goalPath(goalId)}/mind-maps/generations` }),
  });
}

function saveMindMap({
  goalId,
  input,
}: {
  goalId: string;
  input: SaveMindMapInput;
}): Promise<boolean | null> {
  return readChecked({
    read: (contract, json) => contract.savedMindMapStateSchema.safeParse(json).data?.saved,
    request: () => postFromBrowser({ body: input, path: `${goalPath(goalId)}/mind-maps/saved` }),
  });
}

async function readLessonMaps(target: {
  chapterId: string;
  goalId: string;
}): Promise<ChapterLessonMapsView["lessons"] | "gone" | null> {
  const chapter = encodeURIComponent(target.chapterId);
  const path = `${goalPath(target.goalId)}/chapters/${chapter}/lesson-maps` as const;
  const response = await getFromBrowser(path);

  if (response?.status === httpStatus.notFound) {
    return "gone";
  }

  if (!response?.ok) {
    return null;
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The API checks this answer against `ChapterLessonMaps`; that schema would bring every lesson schema into the browser.
  const body = (await response.json().catch(() => null)) as ChapterLessonMapsView | null;
  return body?.lessons ?? null;
}

/**
 * From the browser: making a map takes a minute, which would hold up the page's Server Actions, and
 * a save's Server Action would expire the learner's tags and render again the screen it's on, a
 * lesson's end included.
 */
export function useMindMapActions(
  goalId: string,
): MindMapActions & MindMapLibraryActions & MindMapReaderActions {
  return useMemo(
    () => ({
      lessonMaps: (chapterId) => readLessonMaps({ chapterId, goalId }),
      list: () => listMindMaps(goalId),
      read: (chapterId) => readMindMap({ chapterId, goalId }),
      readStatus: (chapterId) => readMindMapStatus({ chapterId, goalId }),
      request: (chapterId) => requestMindMap({ chapterId, goalId }),
      requestAll: () => requestAllMindMaps(goalId),
      save: (input) => saveMindMap({ goalId, input }),
    }),
    [goalId],
  );
}
