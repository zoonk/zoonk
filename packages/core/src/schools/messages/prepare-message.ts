import "server-only";
import { translateSchoolMessage } from "@zoonk/ai/tasks/schools/translate-school-message";
import { sql } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import { askAboutMessage, mayAiReadMessage } from "../ai/ask-about-message";
import { type TakenWork, finishSchoolWork, oweSchoolWorks } from "../due/school-due";
import { toJson } from "../work/to-json";
import { toDeliveryKind } from "./deliver-message";
import { hideNames, showNames } from "./hide-names";
import { type MessageText, listOptions, readAsks, readTranslations } from "./message-asks";
import { listAboutIds } from "./message-audience";
import { listNameWords } from "./names-of-school";
import { pickLanguage } from "./read-message";

export const PREPARE_WORK = "prepareMessage";

type MessageWork = Pick<TakenWork, "rowId" | "schoolId">;

/** A message goes out in the sender's words rather than wait longer than this many tries. */
const MOST_TRIES = 2;

async function listMissing({
  db,
  messageId,
  school,
}: {
  db: SchoolsDb;
  messageId: string;
  school: SchoolFacts;
}): Promise<string[]> {
  const message = await db.query.schoolMessages.findFirst({
    where: { id: messageId },
    with: { deliveries: { with: { person: { with: { contacts: true } } } } },
  });

  if (!message) {
    return [];
  }

  const { aboutId, audience, deliveries } = message;

  const childIds = listAboutIds({
    audience,
    childIds: deliveries.flatMap((delivery) => delivery.childIds),
  });

  if (!(await mayAiReadMessage({ aboutId, childIds, db, school, startedAt: message.createdAt }))) {
    return [];
  }

  const languages = deliveries.map(({ person }) =>
    pickLanguage({ contacts: person.contacts, person, school }),
  );

  const known = new Set([message.language, ...Object.keys(readTranslations(message.translations))]);
  return [...new Set(languages)].filter((language) => !known.has(language));
}

/** The languages a message still has to be put in, one call each. None when nobody may, or after enough tries. */
export async function listLanguagesToWrite({
  rowId,
  schoolId,
  tries,
}: MessageWork & { tries: number }): Promise<string[]> {
  if (tries > MOST_TRIES) {
    return [];
  }

  return (
    (await workInSchool(schoolId, ({ db, school }) =>
      listMissing({ db, messageId: rowId, school }),
    )) ?? []
  );
}

/** Puts a message in one more language. Throws when the model lost somebody's name, so it's asked again. */
export async function translateMessage({
  language,
  rowId,
  schoolId,
}: MessageWork & { language: string }): Promise<void> {
  const asked = await workInSchool(schoolId, async ({ db, school }) => {
    const message = await db.query.schoolMessages.findFirst({ where: { id: rowId } });
    const country = school.place.slice(0, 2);
    return message && { country, message, names: await listNameWords(db) };
  });

  if (!asked) {
    return;
  }

  const { country, message, names } = asked;
  const options = listOptions(readAsks(message.asks));
  const hidden = hideNames([message.words, ...options].join("\n␞\n"), names);
  const [words = "", ...hiddenOptions] = hidden.text.split("\n␞\n");

  const said = await askAboutMessage({
    ask: () =>
      translateSchoolMessage({
        analytics: { contentScope: "personal", schoolId },
        country,
        from: message.language,
        options: hiddenOptions,
        to: language,
        words,
      }),
    schoolId,
    startedAt: message.createdAt,
  });

  // The school has nothing left this month, so it goes as it was written.
  if (!said) {
    return;
  }

  const { data } = said;

  const shown = showNames([data.words, ...data.options].join("\n␞\n"), hidden);
  const [translated, ...translatedOptions] = shown?.split("\n␞\n") ?? [];

  if (translated === undefined || translatedOptions.length !== options.length) {
    throw new Error("The translation lost a name or an answer");
  }

  // A report may have nothing but its comments, and nothing stays nothing in any language.
  const text: MessageText = { options: translatedOptions, words: message.words && translated };

  await workInSchool(schoolId, async ({ db }) => {
    await db.execute(sql`
      UPDATE school_messages SET updated_at = now(),
        translations = translations || ${JSON.stringify(toJson({ [language]: text }))}::jsonb
      WHERE id = ${rowId}::uuid`);
  });
}

/** Every language that could be written is, so the copies may go. The staff's own page shows it now. */
export async function releaseMessage({ rowId, schoolId }: MessageWork): Promise<void> {
  await workInSchool(schoolId, async ({ db }) => {
    const waiting = await db.query.messageDeliveries.findMany({
      columns: { id: true },
      where: { messageId: rowId, state: "waiting" },
      with: { message: { columns: { isUrgent: true } } },
    });

    await oweSchoolWorks(db, {
      dueAt: new Date(),
      kind: toDeliveryKind(waiting[0]?.message ?? {}),
      rowIds: waiting.map(({ id }) => id),
    });

    await finishSchoolWork(db, { kind: PREPARE_WORK, rowId });
  });

  // A report's words are read beside its marks.
  revalidateCacheTags([
    getSchoolTag({ area: "marks", schoolId }),
    getSchoolTag({ area: "messages", schoolId }),
  ]);
}
