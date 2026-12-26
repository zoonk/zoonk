import "server-only";
import { type Absence } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { hurrySchoolWorks } from "../due/school-due";
import { type MessageAsks, readAsks } from "../messages/message-asks";
import { getSchoolLanguage } from "../messages/read-message";
import { listFamilies, writeMessage } from "../messages/write-message";
import { type StoryStep, readCase } from "./absence-story";
import { type Heard, type ToldCase, isStillNews, readLastHeard } from "./who-heard";

function toNews({ isCorrection, lastSeenAt }: Partial<StoryStep>): "again" | "left" | null {
  if (lastSeenAt) {
    return "left";
  }

  return isCorrection ? "again" : null;
}

type Telling = { absence: Absence & ToldCase; db: SchoolsDb; now: Date; school: SchoolFacts };

async function writeNews({
  absence,
  asks,
  db,
  isNewsTo,
  now,
  school,
}: Telling & {
  asks: MessageAsks;
  /** By the last thing an adult heard, if they heard anything. */
  isNewsTo: (heard: Heard | undefined) => boolean;
}): Promise<void> {
  const { id: absenceId, messages, personId } = absence;
  const lastHeard = readLastHeard(absence);

  // Asked now, so whoever may no longer hear about the child gets nothing more.
  const { recipients } = await listFamilies(db, [personId]);
  const toTell = recipients.filter((one) => isNewsTo(lastHeard.get(one.personId)));

  // The first question is there also with nobody to send it to, so the office sees that somebody has to call.
  if (messages.length > 0 && toTell.length === 0) {
    return;
  }

  const talkOf = new Map(
    messages.flatMap(({ deliveries }) =>
      deliveries.map((copy) => [copy.personId, copy.talkId] as const),
    ),
  );

  await writeMessage({
    db,
    dueAt: now,
    message: {
      aboutId: personId,
      absenceId,
      asks,
      isUrgent: true,
      language: getSchoolLanguage(school),
      senderId: null,
      threadId: messages[0]?.id,
      words: "",
    },
    recipients: toTell.map((one) => ({ ...one, talkId: talkOf.get(one.personId) })),
    school,
  });
}

/** Whoever heard that the child isn't there hears that they are. */
export async function tellArrived(telling: Telling): Promise<void> {
  await writeNews({
    ...telling,
    asks: { kind: "arrived" },
    isNewsTo: (heard) => heard === "away" || heard === "left",
  });
}

/** Asks the family where the child is, once, and tells whoever heard that they're at school that they aren't. */
export async function tellAway({
  isToday,
  ...telling
}: Telling & { isToday: boolean }): Promise<void> {
  const { absence, db, now } = telling;
  const { isAsking, story } = readCase(absence);
  const news = toNews(story.findLast(({ step }) => step === "away") ?? {});

  if (absence.messages.length === 0) {
    // Asking the day after helps nobody: the office has it on its list.
    return isAsking && isToday
      ? writeNews({ ...telling, asks: { kind: "absence", news }, isNewsTo: () => true })
      : undefined;
  }

  if (news) {
    // "She was here until nine" is news also to whoever only heard that she isn't.
    await writeNews({
      ...telling,
      asks: { kind: "absence", news },
      isNewsTo: (heard) => (news === "left" ? heard !== "left" : heard === "here"),
    });
  }

  await askOn({ absence, db, now });
}

/** What they said doesn't hold anymore, so each of them is asked as if nobody had been. */
export async function askAgain(telling: Telling): Promise<void> {
  await writeNews({ ...telling, asks: { kind: "absence", news: null }, isNewsTo: () => true });
}

/** The question is open again for whoever hasn't answered it. */
export async function askOn({ absence, db, now }: Omit<Telling, "school">): Promise<void> {
  const waiting = absence.messages.flatMap(({ asks, deliveries }) =>
    deliveries.filter(
      (copy) => copy.answeredAt === null && isStillNews({ absence, asks: readAsks(asks), copy }),
    ),
  );

  await hurrySchoolWorks(db, {
    dueAt: now,
    kind: "sendUrgent",
    rowIds: waiting.map(({ id }) => id),
  });
}
