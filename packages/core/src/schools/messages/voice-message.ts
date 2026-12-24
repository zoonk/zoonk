import "server-only";
import { createHash } from "node:crypto";
import { get, head, put } from "@vercel/blob";
import { planClipVoicing } from "@zoonk/ai/tasks/audio/plan-clip-voicing";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { takeTry } from "../access/daily-tries";
import { workInSchool } from "../access/work-in-school";
import { askAboutMessage, mayAiReadMessage } from "../ai/ask-about-message";
import { getSchoolFolder } from "../data/school-files";
import { getFamilyWords } from "./family-words/family-words";
import { hideNames, readNamesAs } from "./hide-names";
import { listAboutIds } from "./message-audience";
import { listNameWords } from "./names-of-school";
import { type SeenMessage } from "./see-message";

const MOST_A_DAY = 3;

/** Under the school's own folder, where the same words in the same language are one recording. */
function toPathname({
  language,
  schoolId,
  text,
}: {
  language: string;
  schoolId: string;
  text: string;
}): string {
  const digest = createHash("sha256").update(`${language}\n${text}`).digest("hex");
  return `${getSchoolFolder(schoolId)}voices/${language}/${digest}.mp3`;
}

/** Everything the reader sees, in the order it's on the page, with "your child" where a name was. */
function toSpoken({ message, names }: { message: SeenMessage; names: string[] }): string {
  const { choices, language, title, words } = message;
  const lines = [title, words, ...choices.map(({ label }) => label)].filter(Boolean);
  const { text } = hideNames(lines.join("\n"), names);
  return readNamesAs(text, getFamilyWords(language).yourChild);
}

async function openVoice(pathname: string): Promise<ReadableStream<Uint8Array> | null> {
  const found = await get(pathname, { access: "private", ...getPrivateBlobStore() });
  return found?.stream ?? null;
}

/**
 * Reads a message aloud for a phone with no voice of its own in that language. Made once for the same words, so
 * the question about a child who isn't there is one recording in each language of a school. Null when the
 * school or the family said no to AI, or nobody could voice it.
 */
export async function voiceMessage(
  message: SeenMessage,
): Promise<ReadableStream<Uint8Array> | null> {
  const { id: deliveryId, language, schoolId } = message;

  const known = await workInSchool(schoolId, async ({ db, school }) => {
    const row = await db.messageDelivery.findUniqueOrThrow({
      include: { message: { select: { aboutId: true, audience: true } } },
      where: { id: deliveryId },
    });

    const { aboutId, audience } = row.message;
    const childIds = listAboutIds({ audience, childIds: row.childIds });
    const asked = { aboutId, childIds, db, school };
    return (await mayAiReadMessage(asked)) ? listNameWords(db) : null;
  });

  if (!known) {
    return null;
  }

  const text = toSpoken({ message, names: known });
  const pathname = toPathname({ language, schoolId, text });
  // One nobody asked for yet isn't there, and the store says so with an error.
  const { data: earlier, error: isMissing } = await safeAsync(() =>
    head(pathname, getPrivateBlobStore()),
  );

  if (earlier && !isMissing) {
    return openVoice(pathname);
  }

  if (!(await takeTry({ key: `school-voice:${deliveryId}`, limit: MOST_A_DAY }))) {
    return null;
  }

  const analytics = { contentScope: "personal" as const, schoolId };

  const { data, error } = await safeAsync(() =>
    askAboutMessage(schoolId, async () => {
      const { lookAlike, models } = await planClipVoicing({ analytics, language, text });
      const [model] = models;

      return model
        ? voiceClipWithModel({ analytics, language, lookAlike, model, requestedModel: model, text })
        : null;
    }),
  );

  if (error) {
    reportFailure("A family's message couldn't be read aloud", { error: withoutPayload(error) });
  }

  if (data?.status !== "voiced") {
    return null;
  }

  await put(pathname, Buffer.from(data.clip.audio), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "audio/mpeg",
    ...getPrivateBlobStore(),
  });

  return openVoice(pathname);
}
