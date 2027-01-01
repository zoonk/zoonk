import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { WITH_MESSAGES, isStillNews } from "../absences/who-heard";
import { defineSchoolList } from "../access/define-school-capability";
import { getFullName, getInitials, mapFirstNames } from "../day/shown-name";
import { answerChoiceSchema } from "../messages/answer-choice";
import { composeMessage } from "../messages/compose-message";
import { getFamilyWords } from "../messages/family-words/family-words";
import { asksBack, readAsks, readTranslations } from "../messages/message-asks";
import { getPastDay, pickLanguage } from "../messages/read-message";

/** A question nobody answered in a month isn't waiting anymore. */
const ASKED_DAYS = 30;

const questionSchema = z.object({
  /** The button to its own page, in their language. */
  answer: z.string(),
  /** Whom it's about, by the names their family calls them. */
  children: z.array(z.object({ id: z.string(), initials: z.string(), name: z.string() })),
  choices: z.array(answerChoiceSchema),
  deliveryId: z.string(),
  /** Who at school asks. Null when it's the school itself. */
  from: z.object({ id: z.string(), initials: z.string(), name: z.string() }).nullable(),
  kind: z.string(),
  language: z.string(),
  schoolId: z.string(),
  title: z.string(),
  words: z.string(),
});
export type FamilyQuestion = z.output<typeof questionSchema>;

/** What waits for this family's answer, in every school, the one about a child missing today first. */
export const listQuestions = defineSchoolList({
  area: "messages",
  audiences: ["family"],
  from: () => "everySchool",
  input: z.strictObject({}),
  isOnPhone: true,
  name: "listQuestions",
  output: z.array(questionSchema),
  run: async ({ now, personIds, reach, schools }) => {
    const rows = await reach.messageDeliveries.findMany({
      orderBy: { createdAt: "desc" },
      where: {
        answeredAt: { isNull: true },
        createdAt: { gte: new Date(now.getTime() - ASKED_DAYS * MS_PER_DAY) },
        message: { fromFamily: false },
        personId: { in: [...personIds] },
      },
      with: {
        message: { with: { absence: WITH_MESSAGES, sender: true } },
        person: { with: { contacts: { columns: { language: true } } } },
      },
    });

    const children = await reach.schoolPeople.findMany({
      where: { id: { in: rows.flatMap(({ childIds }) => childIds) } },
    });

    const names = mapFirstNames(children);

    // A teacher who asked twice about one child wants one meeting, so the last time is the one that waits.
    const once = new Map(
      rows.toReversed().map((row) => {
        const asks = readAsks(row.message.asks);
        const isMeeting = asks?.kind === "meeting";

        return [
          isMeeting ? `${row.message.aboutId}:${asks.teacherId}:${row.personId}` : row.id,
          row,
        ];
      }),
    );

    const asked = [...once.values()].toSorted(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );

    const waiting = asked.flatMap((copy) => {
      const { childIds, id, message, person, schoolId } = copy;
      const { absence } = message;
      const asks = readAsks(message.asks);
      const school = schools.find((one) => one.id === schoolId);

      const isAsked = asksBack(asks) && (absence === null || isStillNews({ absence, asks, copy }));

      if (!isAsked || !school) {
        return [];
      }

      const past = getPastDay({ absence, now, timeZone: school.timeZone });

      const { choices, language, title, words } = composeMessage({
        asks,
        children: childIds.flatMap((childId) => names.get(childId) ?? []),
        language: pickLanguage({ contacts: person.contacts, person, school }),
        original: { language: message.language, words: message.words },
        past,
        teacher: message.sender ? getFullName(message.sender) : "",
        translations: readTranslations(message.translations),
      });

      return [
        {
          answer: getFamilyWords(language).answer,
          children: children
            .filter((child) => childIds.includes(child.id))
            .map((child) => ({
              id: child.id,
              initials: getInitials(child),
              name: child.calledName ?? child.givenName,
            })),
          choices,
          deliveryId: id,
          from: message.sender && {
            id: message.sender.id,
            initials: getInitials(message.sender),
            name: getFullName(message.sender),
          },
          isFirst: asks.kind === "absence" && past === null,
          kind: asks.kind,
          language,
          schoolId,
          title,
          words,
        },
      ];
    });

    return waiting.toSorted((a, b) => Number(b.isFirst) - Number(a.isFirst));
  },
});
