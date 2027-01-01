import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { LIBRARY_PEOPLE } from "@zoonk/ai/tasks/drawn-lesson/people";
import { type IconCandidate } from "@zoonk/ai/tasks/icons/icon-match";
import { type IconNeed, normalizeIconName } from "@zoonk/ai/tasks/icons/icon-need";
import {
  // oxlint-disable-next-line zoonk/no-current-prompt-version -- Labels a new icon with the style that drew it; no lookup reads it.
  LESSON_ICON_STYLE_VERSION,
  generateLessonIconImage,
} from "@zoonk/ai/tasks/icons/lesson-icon-image";
import { type GenerationStatus, db, matching, sql, tables } from "@zoonk/db";
import { uploadImage } from "../../images/upload-image";
import { LESSON_ICON_DOCUMENT } from "../identity/_utils/search-documents";
import { findRankedIds, orderByIds, toTextSearch } from "../identity/_utils/text-search-sql";
import { type PrivateTo, getPrivateReaderId } from "../private-to";
import { type IconFiles, toIconFiles } from "./_utils/icon-files";
import { readPersonFiles } from "./_utils/person-files";

export type LibraryIcon = IconCandidate & { status: GenerationStatus };

export function findIconsByName(names: readonly string[]): Promise<LibraryIcon[]> {
  return names.length === 0
    ? Promise.resolve([])
    : db.query.lessonIcons.findMany({
        columns: { id: true, name: true, status: true, tags: true },
        where: { name: { in: [...names] } },
      });
}

export async function searchIconCandidates(need: IconNeed): Promise<IconCandidate[]> {
  const search = toTextSearch({
    language: "en",
    terms: [need.name, ...need.name.split(" "), ...need.searchWords],
  });

  if (!search) {
    return [];
  }

  const ids = await findRankedIds({
    document: LESSON_ICON_DOCUMENT,
    filters: sql`i.status = 'completed'`,
    search,
  });

  const icons = await db.query.lessonIcons.findMany({
    columns: { id: true, name: true, tags: true },
    where: { id: { in: [...ids] } },
  });

  return orderByIds(ids, icons);
}

async function uploadIcon(name: string, files: IconFiles) {
  const slug = name.replaceAll(" ", "-");

  const [large, small] = await Promise.all([
    uploadImage({ fileName: `library/icons/${slug}-256.webp`, image: files.large }),
    uploadImage({ fileName: `library/icons/${slug}-96.webp`, image: files.small }),
  ]);

  if (large.error) {
    throw large.error;
  }

  if (small.error) {
    throw small.error;
  }

  return { smallUrl: small.data, url: large.data };
}

/**
 * The first lesson to name one of our people puts them in the library. A private lesson may too: the
 * pictures are our own, so nothing in them comes from the lesson.
 */
export async function addLibraryPeople(names: readonly string[]): Promise<void> {
  const named = new Set(names.map((name) => normalizeIconName(name)));
  const people = LIBRARY_PEOPLE.filter((name) => named.has(name));
  const known = new Set((await findIconsByName(people)).map(({ name }) => name));

  await Promise.all(
    people
      .filter((name) => !known.has(name))
      .map(async (name) => {
        const files = await uploadIcon(name, await readPersonFiles(name));

        await db
          .insert(tables.lessonIcons)
          .values({
            ...files,
            name,
            runId: "people",
            status: "completed",
            styleVersion: LESSON_ICON_STYLE_VERSION,
          })
          .onConflictDoNothing();
      }),
  );
}

export type IconClaim = { claimed: boolean; iconId: string; need: IconNeed };

/** A name every lesson's writer is offered, with no words of the lesson's own. */
function isOffered({ name, searchWords }: IconNeed): boolean {
  return searchWords.length === 0 && LIBRARY_PICTURES.has(name);
}

/**
 * Internal workflow bridge: inserts a running row for each new name, and only the run whose insert
 * won draws it, including after a retry of its claim step; the others link the row as it is, and
 * lessons show its icon once it's completed. A draw that never finishes leaves its row running and
 * the name without an icon, as a refused one does: no run takes the claim over or waits for it.
 *
 * Every lesson shares the library, with each icon's name, words and drawing at a public address. A
 * private lesson adds only names every lesson is offered: any other, read from its screens, could
 * tell what its learner or team works on.
 */
export async function claimLessonIcons({
  needs,
  readers,
  runId,
}: {
  needs: readonly IconNeed[];
  /** Who may open the lesson that asks. */
  readers: PrivateTo;
  runId: string;
}): Promise<IconClaim[]> {
  await addLibraryPeople(needs.map(({ name }) => name));

  const added = getPrivateReaderId(readers) ? needs.filter((need) => isOffered(need)) : needs;

  if (added.length > 0) {
    await db
      .insert(tables.lessonIcons)
      .values(
        added.map((need) => ({
          name: need.name,
          runId,
          status: "running" as const,
          styleVersion: LESSON_ICON_STYLE_VERSION,
          tags: need.searchWords,
        })),
      )
      .onConflictDoNothing();
  }

  const rows = await db.query.lessonIcons.findMany({
    columns: { id: true, name: true, runId: true },
    where: { name: { in: needs.map((need) => need.name) } },
  });

  const byName = new Map(rows.map((icon) => [icon.name, icon]));

  return needs.flatMap((need) => {
    const icon = byName.get(need.name);
    return icon ? [{ claimed: icon.runId === runId, iconId: icon.id, need }] : [];
  });
}

/** Null when the image models refuse the subject. */
export async function drawIcon({
  analytics,
  need,
}: {
  analytics?: AiGenerationContext;
  need: IconNeed;
}) {
  const generated = await generateLessonIconImage({ analytics, need });

  if (!generated) {
    return null;
  }

  const { data, provenance } = generated;

  return {
    ...(await uploadIcon(need.name, await toIconFiles(data.image.uint8Array))),
    generatedAt: new Date(provenance.generatedAt),
    model: provenance.model,
    promptVersion: provenance.promptVersion,
    styleVersion: LESSON_ICON_STYLE_VERSION,
  };
}

/**
 * Internal workflow bridge: draws a name this run claimed and completes its row. A refused one is
 * recorded as failed at once, since a lesson waits for its icons. Says whether the name has its icon.
 */
export async function drawLessonIcon({
  analytics,
  iconId,
  need,
}: {
  analytics?: AiGenerationContext;
  iconId: string;
  need: IconNeed;
}): Promise<boolean> {
  const icon = await db.query.lessonIcons.findFirst({
    columns: { status: true },
    where: { id: iconId },
  });

  // A step replayed after its row completed has nothing left to draw.
  if (icon?.status !== "running") {
    return icon?.status === "completed";
  }

  const drawn = await drawIcon({ analytics, need });

  if (!drawn) {
    await db
      .update(tables.lessonIcons)
      .set({ status: "failed" })
      .where(matching.lessonIcons({ id: iconId, status: "running" }));

    return false;
  }

  await db
    .update(tables.lessonIcons)
    .set({ ...drawn, status: "completed" })
    .where(matching.lessonIcons({ id: iconId, status: "running" }));

  return true;
}

/** After its draw step's retries, so an outage leaves the name for the next lesson that asks. */
export async function releaseLessonIcon(iconId: string): Promise<void> {
  await db
    .delete(tables.lessonIcons)
    .where(matching.lessonIcons({ id: iconId, status: "running" }));
}
