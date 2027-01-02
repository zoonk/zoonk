import { type Filter, type TransactionClient, matching, sameAs, tables } from "@zoonk/db";
import { toAudioData } from "../../../library/language/_utils/audio-data";
import { readSavedLessonMap } from "../../../library/lessons/lesson-map";
import { linkScreenMarks } from "../../_utils/screen-marks";
import { type ProducedContentFixMedia } from "../../media-schema";
import { type FixContext } from "../fix-handler";
import { type ScreenSnapshot, type StoredScreens } from "./schema";

function linkIdeaIcon({
  after,
  iconId,
  position,
}: {
  after: ScreenSnapshot;
  iconId: string;
  position: number;
}) {
  const map = readSavedLessonMap(after.summary);
  const idea = map?.ideas[position];

  if (map && idea) {
    idea.iconId = iconId;
    after.summary = map;
  }
}

/** A screen's own picture or alphabet clip; false for any other link. */
function linkScreenAsset({
  after,
  link,
  media,
  now,
}: {
  after: ScreenSnapshot;
  link: NonNullable<StoredScreens["mediaLinks"]>[number];
  media?: ProducedContentFixMedia;
  now: Date;
}): boolean {
  if (link.target !== "picture" && link.target !== "alphabet") {
    return false;
  }

  const screen = after.screens.find(({ position }) => position === link.position);

  if (link.target === "picture" && media?.kind === "picture") {
    if (screen) {
      screen.mediaAssetId = media.mediaAssetId;
      screen.pictureAvailableAt = now.toISOString();
    }

    return true;
  }

  if (link.target === "alphabet" && media?.kind === "clip") {
    if (screen) {
      screen.content.audioUrl = media.url;
    }

    return true;
  }

  return false;
}

/** An idea's icon, a screen list's marks or a word's or sentence's clip; false for any other link. */
function linkLessonMedia({
  after,
  link,
  media,
}: {
  after: ScreenSnapshot;
  link: NonNullable<StoredScreens["mediaLinks"]>[number];
  media?: ProducedContentFixMedia;
}): boolean {
  if (link.target === "idea" && media?.kind === "ideaIcon") {
    if (media.iconId) {
      linkIdeaIcon({ after, iconId: media.iconId, position: link.position });
    }

    return true;
  }

  if (link.target === "marks" && media?.kind === "marks") {
    linkScreenMarks({
      marked: media,
      positions: link.positions,
      remarked: link.remarked ?? [],
      screens: after.screens,
    });

    return true;
  }

  if ("id" in link && media?.kind === "clip") {
    const rows = link.target === "word" ? after.words : after.sentences;
    const row = rows.find(({ id }) => id === link.id);

    if (row) {
      row.audioUrl = media.url;
    }

    return true;
  }

  return false;
}

export function resolvePublishedScreens(change: StoredScreens, context: FixContext) {
  const provenance = {
    generatedAt: context.now.toISOString(),
    model: context.writer,
    promptVersion: "setScreens",
    runId: context.fixId,
  };

  const snapshot = structuredClone(change.after);

  const after = {
    ...snapshot,
    screens: snapshot.screens.map((screen) => ({
      ...screen,
      provenance: screen.provenance ?? provenance,
    })),
  };

  for (const link of change.mediaLinks ?? []) {
    const media = context.media.get(link.key);

    if (
      !linkScreenAsset({ after, link, media, now: context.now }) &&
      !linkLessonMedia({ after, link, media })
    ) {
      throw new Error(`Missing reviewed lesson media for ${link.key}`);
    }
  }

  return after;
}

export async function linkVocabularyMedia(
  tx: TransactionClient,
  change: StoredScreens,
  context: FixContext,
) {
  await Promise.all(
    (change.mediaLinks ?? []).map(async (link) => {
      if (link.target !== "word" && link.target !== "sentence") {
        return;
      }

      const media = context.media.get(link.key);

      if (media?.kind !== "clip") {
        throw new Error(`Missing reviewed vocabulary clip for ${link.key}`);
      }

      const data = toAudioData(media);

      const provenance = {
        model: context.writer,
        promptVersion: "setScreens",
        runId: context.fixId,
      };

      const where = {
        audioUrl: { isNull: true },
        id: link.id,
        targetLanguage: link.language,
      } satisfies Filter<"words">;

      const saveWord = async () => {
        const word = change.after.words.find(({ id }) => id === link.id);

        if (!word) {
          throw new Error("Missing reviewed word");
        }

        return link.create
          ? tx
              .insert(tables.words)
              .values({
                ...data,
                ...provenance,
                id: word.id,
                ...(link.readingKey
                  ? {
                      meaning: word.translation,
                      readingKey: link.readingKey,
                      readingLanguage: link.readingLanguage,
                    }
                  : {}),
                organizationId: word.organizationId,
                romanization: word.romanization,
                targetLanguage: link.language,
                word: word.word,
              })
              .onConflictDoNothing()
          : tx
              .update(tables.words)
              .set(data)
              .where(
                matching.words({
                  ...where,
                  organizationId: word.organizationId,
                  readingKey: link.readingKey ?? "",
                  romanization: sameAs(word.romanization),
                  word: word.word,
                }),
              );
      };

      const saveSentence = async () => {
        const sentence = change.after.sentences.find(({ id }) => id === link.id);

        if (!sentence) {
          throw new Error("Missing reviewed sentence");
        }

        return link.create
          ? tx
              .insert(tables.sentences)
              .values({
                ...data,
                ...provenance,
                id: sentence.id,
                organizationId: sentence.organizationId,
                readingKey: link.readingKey ?? "",
                romanization: sentence.romanization,
                sentence: sentence.sentence,
                targetLanguage: link.language,
              })
              .onConflictDoNothing()
          : tx
              .update(tables.sentences)
              .set(data)
              .where(
                matching.sentences({
                  ...where,
                  organizationId: sentence.organizationId,
                  readingKey: link.readingKey ?? "",
                  romanization: sameAs(sentence.romanization),
                  sentence: sentence.sentence,
                }),
              );
      };

      const { rowCount } = await (link.target === "word" ? saveWord() : saveSentence());

      if (rowCount !== 1) {
        throw new Error("The shared vocabulary changed during approval.");
      }
    }),
  );
}
