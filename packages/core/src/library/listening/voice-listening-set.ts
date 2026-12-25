import "server-only";
import { combineStoredProvenance } from "@zoonk/ai/provenance/combine-task-provenance";
import {
  type ListeningPart,
  joinListeningParts,
  splitListeningParts,
} from "@zoonk/ai/tasks/audio/voice-listening-script";
import { type ItemSet, db, foundRow, matching, tables } from "@zoonk/db";
import { uploadAudio } from "../../audio/upload-audio";
import { createOrFindByIdentity, toProvenanceData } from "../_utils/library-rows";
import { getListeningAudioKey } from "./listening-audio-key";
import { readListeningPart } from "./listening-audio-part";
import { type ListeningContent, listeningContentSchema } from "./listening-content";

export { storeListeningPart } from "./listening-audio-part";

function findRecording(reuseKey: string) {
  return db.query.mediaAssets.findFirst({ where: { reuseKey } }).then((row) => row ?? null);
}

async function attachRecording(set: ItemSet, mediaAssetId: string) {
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(tables.itemSets)
      .set({ mediaAssetId })
      .where(
        matching.itemSets({
          id: set.id,
          mediaAssetId: { isNull: true },
          updatedAt: { eq: set.updatedAt },
        }),
      );

    if (!updated.rowCount) {
      const current = await tx.query.itemSets.findFirst({
        columns: { mediaAssetId: true },
        where: { id: set.id },
      });

      if (current?.mediaAssetId !== mediaAssetId) {
        throw new Error("Listening set changed before its recording was attached");
      }
    }
  });
}

type RecordingPlan =
  | { status: "ready" }
  | { status: "missing" }
  | { status: "unvoiced"; language: string; parts: ListeningPart[]; reuseKey: string };

function splitScript(content: ListeningContent) {
  const speakers = new Map(content.script.speakers.map((speaker) => [speaker.key, speaker]));

  const lines = content.script.turns.map((turn) => {
    const speaker = speakers.get(turn.speaker);

    if (!speaker) {
      throw new Error("Missing listening speaker");
    }

    return { accent: speaker.accent, text: turn.text, voice: speaker.voice };
  });

  return splitListeningParts({ language: content.scriptLanguage, lines });
}

async function loadRecording(setId: string) {
  const set = await db.query.itemSets.findFirst({ where: { id: setId } });

  if (!set || set.kind !== "audio") {
    return { status: "missing" } as const;
  }

  if (set.mediaAssetId) {
    return { status: "ready" } as const;
  }

  const content = listeningContentSchema.parse(set.content);
  const reuseKey = getListeningAudioKey(content);
  const existing = await findRecording(reuseKey);

  if (existing) {
    await attachRecording(set, existing.id);
    return { status: "ready" } as const;
  }

  return { content, reuseKey, set, status: "unvoiced" } as const;
}

export async function findListeningRecording(setId: string) {
  const recording = await loadRecording(setId);

  return recording.status === "unvoiced"
    ? { reuseKey: recording.reuseKey, status: recording.status }
    : recording;
}

export async function prepareListeningRecording(setId: string): Promise<RecordingPlan> {
  const recording = await loadRecording(setId);

  if (recording.status !== "unvoiced") {
    return recording;
  }

  const { content, reuseKey } = recording;

  return {
    language: content.scriptLanguage,
    parts: splitScript(content),
    reuseKey,
    status: "unvoiced",
  };
}

export async function publishListeningRecording({
  setId,
  reuseKey,
}: {
  setId: string;
  reuseKey: string;
}): Promise<boolean> {
  const recording = await loadRecording(setId);

  if (recording.status !== "unvoiced") {
    return recording.status === "ready";
  }

  if (recording.reuseKey !== reuseKey) {
    return false;
  }

  const { content, set } = recording;

  const parts = await Promise.all(
    splitScript(content).map((part, index) => readListeningPart({ index, part, reuseKey })),
  );

  const provenance = combineStoredProvenance(parts);
  const voiced = await joinListeningParts(parts);

  const upload = await uploadAudio({
    audio: voiced.audio,
    fileName: `library/listening/${content.scriptLanguage}.${voiced.format}`,
  });

  if (upload.error) {
    throw upload.error;
  }

  const { row } = await createOrFindByIdentity({
    create: () =>
      db
        .insert(tables.mediaAssets)
        .values({
          durationMs: voiced.durationMs,
          kind: "audio",
          language: content.scriptLanguage,
          mimeType: "audio/mpeg",
          prompt: content.script.turns.map((turn) => turn.text).join("\n"),
          reuseKey,
          url: upload.data,
          visibility: "public",
          ...toProvenanceData(provenance),
        })
        .returning()
        .then(foundRow),
    findExisting: () => findRecording(reuseKey),
  });

  await attachRecording(set, row.id);
  return true;
}
