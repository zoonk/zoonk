import "server-only";
import { createHash } from "node:crypto";
import { get, head, put } from "@vercel/blob";
import { planClipVoicing } from "@zoonk/ai/tasks/audio/plan-clip-voicing";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { foundRow } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { takeTry } from "../access/daily-tries";
import { workInSchool } from "../access/work-in-school";
import { askAboutMessage, mayAiReadMessage } from "../ai/ask-about-message";
import { getSchoolFolder } from "../data/school-files";
import { NAME_PARTS } from "../day/shown-name";
import { hasLessons } from "../plans/school-plan";
import { getFamilyWords } from "./family-words/family-words";
import { hideNames, listNamesIn, sayNames, toNameWords } from "./hide-names";
import { listAboutIds } from "./message-audience";
import { listNameWords } from "./names-of-school";
import { type SeenMessage } from "./see-message";

const MOST_A_DAY = 3;
/** For one adult, in every message of theirs together. */
const MOST_A_PERSON_A_DAY = 30;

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

type Named = { calledName: string | null; familyName: string | null; givenName: string };

const isOneOf = (names: readonly string[], word: string) => listNamesIn(word, names).size > 0;

/** Their own child, by a first name: a family name alone may be a teacher's, or their own. */
function isTheirChild(children: readonly Named[], words: readonly string[]): boolean {
  const byFirst = children.flatMap(({ calledName, givenName }) => [calledName, givenName]);
  const first = toNameWords(byFirst);
  const every = toNameWords([...byFirst, ...children.map(({ familyName }) => familyName)]);

  return words.some((word) => isOneOf(first, word)) && words.every((word) => isOneOf(every, word));
}

/**
 * Everything the reader sees, in the order it's on the page. Their child is "your child", anybody else is
 * "someone from the school", and a phone or an address isn't read out: it's on the page.
 */
function toSpoken({
  children,
  message,
  names,
}: {
  children: readonly Named[];
  message: SeenMessage;
  names: readonly string[];
}): string {
  const { choices, language, title, words } = message;
  const lines = [title, words, ...choices.map(({ label }) => label)].filter(Boolean);
  const { someone, yourChild } = getFamilyWords(language);

  return sayNames(hideNames(lines.join("\n"), names), (hidden) => {
    if (isTheirChild(children, hidden)) {
      return yourChild;
    }

    return hidden.some((word) => hideNames(word, []).names.length > 0) ? "" : someone;
  });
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
    const row = foundRow(
      await db.query.messageDeliveries.findFirst({
        where: { id: deliveryId },
        with: { message: { columns: { aboutId: true, audience: true } } },
      }),
    );

    const { aboutId, audience } = row.message;
    const childIds = listAboutIds({ audience, childIds: row.childIds });

    // Every plan puts words in a family's language, and only one gives them a voice.
    if (!hasLessons(school.plan) || !(await mayAiReadMessage({ aboutId, childIds, db, school }))) {
      return null;
    }

    const children = await db.query.schoolPeople.findMany({
      ...NAME_PARTS,
      where: { id: { in: [...row.childIds] } },
    });

    return { children, names: await listNameWords(db), personId: row.personId };
  });

  if (!known) {
    return null;
  }

  const { personId, ...said } = known;
  const text = toSpoken({ message, ...said });
  const pathname = toPathname({ language, schoolId, text });
  // One nobody asked for yet isn't there, and the store says so with an error.
  const { data: earlier, error: isMissing } = await safeAsync(() =>
    head(pathname, getPrivateBlobStore()),
  );

  if (earlier && !isMissing) {
    return openVoice(pathname);
  }

  const isInTime =
    (await takeTry({ key: `school-voice:${deliveryId}`, limit: MOST_A_DAY })) &&
    (await takeTry({ key: `school-voices:${personId}`, limit: MOST_A_PERSON_A_DAY }));

  if (!isInTime) {
    return null;
  }

  const analytics = { contentScope: "personal" as const, schoolId };

  const { data, error } = await safeAsync(() =>
    askAboutMessage({
      ask: async () => {
        const { lookAlike, models } = await planClipVoicing({ analytics, language, text });
        const [model] = models;

        return model
          ? voiceClipWithModel({
              analytics,
              language,
              lookAlike,
              model,
              requestedModel: model,
              text,
            })
          : null;
      },
      schoolId,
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
