import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type CallWait } from "@zoonk/ai/provider-options";
import { type IconCandidate, matchLessonIcons } from "@zoonk/ai/tasks/icons/icon-match";
import { type IconNeed, toExactNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { db, jsonAt, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import {
  type LibraryIcon,
  findIconsByName,
  searchIconCandidates,
} from "../icons/lesson-icon-library";
import { readSavedLessonMap } from "../lessons/lesson-map";
import { toPreparedVersion } from "../lessons/lesson-versions";
import { readSavedStepMarks } from "./step-marks";
import { type LessonIconRequest, savePreparedMap } from "./tag-lesson-marks";

/**
 * `iconId` is the library icon to reuse, or null for one to draw from `need`. `name` is what the
 * lesson's marks asked for, which `need` leaves only when the library has it for something else.
 */
export type PickedIcon = { iconId: string | null; name: string; need: IconNeed };

type NamedIcons = ReadonlyMap<string, LibraryIcon>;

/** The icon of the need's own name goes first, but another can fit better: a word can mean two things. */
async function findCandidates(named: NamedIcons, need: IconNeed): Promise<IconCandidate[]> {
  const found = await searchIconCandidates(need);
  const own = named.get(need.name);
  return own ? [own, ...found.filter((icon) => icon.id !== own.id)] : found;
}

async function decideReuse({
  analytics,
  named,
  requests,
  wait,
}: {
  analytics?: AiGenerationContext;
  named: NamedIcons;
  requests: readonly LessonIconRequest[];
  wait?: CallWait;
}): Promise<Map<string, string>> {
  const searched = await Promise.all(
    requests.map(async (request) => ({
      ...request,
      candidates: await findCandidates(named, request.need),
    })),
  );

  const needs = searched.filter((request) => request.candidates.length > 0);

  if (needs.length === 0) {
    return new Map();
  }

  const { data } = await matchLessonIcons({ analytics, needs, wait });

  return new Map(
    needs.flatMap((request, index) => {
      const reuse = data[index];
      return reuse ? [[request.need.name, reuse]] : [];
    }),
  );
}

/**
 * The map shows the ideas side by side to tell them apart, so a library icon goes to one idea: the
 * one that asked for it by name, or else the first. The others draw their own.
 */
function keepIdeasApart({
  named,
  requests,
  reused,
}: {
  named: NamedIcons;
  requests: readonly LessonIconRequest[];
  reused: ReadonlyMap<string, string>;
}): Map<string, string> {
  const ideas = requests.flatMap(({ forIdea, need: { name } }) => {
    const iconId = forIdea ? reused.get(name) : undefined;
    return iconId ? [{ iconId, isItsName: named.get(name)?.id === iconId, name }] : [];
  });

  const byIcon = Map.groupBy(
    ideas.toSorted((left, right) => Number(right.isItsName) - Number(left.isItsName)),
    (idea) => idea.iconId,
  );

  const apart = new Set(
    ideas.flatMap(({ iconId, name }) => (byIcon.get(iconId)?.[0]?.name === name ? [] : [name])),
  );

  return new Map([...reused].filter(([name]) => !apart.has(name)));
}

/**
 * Internal workflow bridge: a text search finds candidates for each request, and one model call
 * decides reuse or draw. The library draws a name once, so a request turned down for the icon of its
 * own name is drawn under the exact name among its words. One without such words, or whose name
 * failed before, gets no icon. A name another lesson is still drawing is linked as it is.
 */
export async function pickLessonIcons({
  analytics,
  requests,
  wait,
}: {
  analytics?: AiGenerationContext;
  requests: readonly LessonIconRequest[];
  wait?: CallWait;
}): Promise<PickedIcon[]> {
  const existing = await findIconsByName(
    requests.flatMap(({ need }) => [need, toExactNeed(need)].flatMap((asked) => asked?.name ?? [])),
  );

  const named = new Map(existing.map((icon) => [icon.name, icon]));

  const decided = await decideReuse({
    analytics,
    named,
    requests: requests.filter(
      ({ need }) => (named.get(need.name)?.status ?? "completed") === "completed",
    ),
    wait,
  });

  const reused = keepIdeasApart({ named, requests, reused: decided });

  return requests.flatMap(({ need }): PickedIcon[] => {
    const { name } = need;
    const iconId = reused.get(name);

    if (iconId) {
      return [{ iconId, name, need }];
    }

    const toDraw = named.get(name)?.status === "completed" ? toExactNeed(need) : need;
    const holder = toDraw && named.get(toDraw.name);

    return toDraw && (!holder || holder.status === "running")
      ? [{ iconId: holder?.id ?? null, name, need: toDraw }]
      : [];
  });
}

function linkIcon<
  T extends { iconId?: string | null; iconNeed?: IconNeed | null; iconPending?: boolean },
>({ linked, saved }: { linked: ReadonlyMap<string, string>; saved: T }): T {
  const iconId = (saved.iconNeed && linked.get(saved.iconNeed.name)) || null;
  return { ...saved, iconId, iconPending: false };
}

/**
 * Internal workflow bridge: links each icon, drawn or still drawing, to the screens and ideas that
 * asked for it and stops waiting for the rest; reads show an icon once its row is completed.
 */
export async function linkLessonIcons({
  lessonId,
  picked,
}: {
  lessonId: string;
  picked: readonly { iconId: string | null; name: string }[];
}): Promise<void> {
  const found = await db.query.lessons.findFirst({
    columns: { stagedSummary: true, summary: true },
    where: { id: lessonId },
    with: {
      steps: {
        columns: { id: true, marks: true, staged: true },
        where: { retiredAt: { isNull: true } },
      },
    },
  });

  if (!found) {
    return;
  }

  const lesson = toPreparedVersion(found);

  const linked = new Map(picked.flatMap(({ iconId, name }) => (iconId ? [[name, iconId]] : [])));

  const pendingSteps = lesson.steps.flatMap(({ id, marks }) => {
    const saved = readSavedStepMarks(marks);
    return saved?.iconPending ? [{ id, marks, saved }] : [];
  });

  const map = readSavedLessonMap(lesson.summary);

  await db.transaction(async (tx) => {
    for (const { id, marks, saved } of pendingSteps) {
      // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
      await tx
        .update(tables.steps)
        .set({ marks: linkIcon({ linked, saved }) })
        .where(matching.steps({ RAW: (row) => jsonAt(row.marks).eq(marks), id }));
    }

    if (map?.ideas.some((idea) => idea.iconPending) && lesson.summary !== null) {
      await savePreparedMap(tx, {
        lessonId,
        map: {
          ...map,
          ideas: map.ideas.map((idea) =>
            idea.iconPending ? linkIcon({ linked, saved: idea }) : idea,
          ),
        },
        read: lesson.summary,
        staged: lesson.staged,
      });
    }
  });

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
}
