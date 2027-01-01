import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getFullName, getInitials, mapFirstNames } from "../day/shown-name";
import { answerChoiceSchema } from "./answer-choice";
import { composeMessage } from "./compose-message";
import { answerSchema, deliveryStates, toAnswer } from "./family-answer";
import { readAnswer, readAsks } from "./message-asks";
import { audienceSchema, readAudience } from "./message-audience";
import { pickLanguage } from "./read-message";

const reachedSchema = z.object({
  answer: answerSchema.nullable(),
  children: z.array(z.string()),
  deliveryId: z.string(),
  /** They wrote back, and the talk with them opens from here. */
  hasWritten: z.boolean(),
  initials: z.string(),
  isOpened: z.boolean(),
  name: z.string(),
  state: deliveryStates,
  /** Whose families these are, as the class shows them. */
  students: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** A message to many: how many it reached, and what each family said. */
export const seeSentMessage = defineSchoolRead({
  area: "messages",
  input: z.strictObject({ deliveryId: uuidSchema() }),
  isOnPhone: true,
  name: "seeSentMessage",
  output: z.object({
    at: z.iso.datetime(),
    audience: audienceSchema.nullable(),
    choices: z.array(answerChoiceSchema),
    families: z.array(reachedSchema),
    kind: z.string(),
    /** Every language it went out in. */
    languages: z.array(z.string()),
    schoolId: z.string(),
    /** Students with nobody who may hear about them. */
    withoutAdult: z.array(z.string()),
    words: z.string(),
  }),
  run: async ({ db, school }, { deliveryId }) => {
    const { message } = foundRow(
      await db.query.messageDeliveries.findFirst({
        where: { id: deliveryId },
        with: {
          message: {
            with: {
              deliveries: {
                with: { person: { with: { contacts: { columns: { language: true } } } } },
              },
              replies: { columns: { senderId: true } },
            },
          },
        },
      }),
    );

    const children = await db.query.schoolPeople.findMany({
      where: { id: { in: message.deliveries.flatMap(({ childIds }) => childIds) } },
    });

    const names = mapFirstNames(children);

    const wrote = new Set(message.replies.map(({ senderId }) => senderId));
    const asks = readAsks(message.asks);
    const audience = readAudience(message.audience);

    const { choices } = composeMessage({
      asks,
      children: [],
      language: message.language,
      original: message,
      teacher: "",
      translations: {},
    });

    return {
      at: message.createdAt.toISOString(),
      audience,
      choices,
      families: message.deliveries.map(({ answer, childIds, id, openedAt, person, state }) => ({
        answer: toAnswer(readAnswer(answer)),
        children: childIds.flatMap((childId) => names.get(childId) ?? []),
        deliveryId: id,
        hasWritten: wrote.has(person.id),
        initials: getInitials(person),
        isOpened: openedAt !== null,
        name: getFullName(person),
        state,
        students: children
          .filter((child) => childIds.includes(child.id))
          .map((child) => ({ id: child.id, name: getFullName(child) })),
      })),
      kind: asks?.kind ?? "tells",
      languages: [
        ...new Set(
          message.deliveries.map(({ person }) =>
            pickLanguage({ contacts: person.contacts, person, school }),
          ),
        ),
      ],
      schoolId: school.id,
      withoutAdult: audience?.withoutAdult ?? [],
      words: message.words,
    };
  },
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});
