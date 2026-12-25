import { type Absence } from "@zoonk/db";
import { z } from "zod";

/**
 * `away`: a class says they aren't here. `here`: a class saw them. `explained`: the school wrote down why.
 * `announced` and `answered`: the family. `alarm`: nobody knows where they are. `told`: someone at school heard of
 * the alarm, or that the family wrote. `calling`: they're on it. `reached`: an adult heard it by phone. `found`:
 * somebody at school wrote where they are.
 */
const storySchema = z.array(
  z.object({
    /** Whom a call reached. */
    adultId: z.string().optional(),
    at: z.coerce.date(),
    choice: z.enum(["later", "other", "sick", "unknown"]).nullable().optional(),
    deliveryId: z.string().optional(),
    /** The marks this answer excused, with the code each had. */
    excused: z.array(z.object({ code: z.string(), markId: z.string() })).optional(),
    /** The paper that came with it, which is about the child's health. */
    file: z.string().nullable().optional(),
    /** The class had said they were here, and that was wrong. */
    isCorrection: z.boolean().optional(),
    /** It settles nothing until a person at school reads it. */
    isUnread: z.boolean().optional(),
    /** They wrote on a day of an open case, and nobody can tell if it's about it. */
    isUnsure: z.boolean().optional(),
    /** When a class last had them, for someone who was here and then wasn't. */
    lastSeenAt: z.coerce.date().optional(),
    personId: z.string().nullable(),
    step: z.enum([
      "alarm",
      "announced",
      "answered",
      "away",
      "calling",
      "explained",
      "found",
      "here",
      "reached",
      "told",
    ]),
    voice: z.string().nullable().optional(),
    /** Sealed. */
    words: z.string().nullable().optional(),
  }),
);

export type StoryStep = z.output<typeof storySchema>[number];

export function readStory(stored: unknown): StoryStep[] {
  return storySchema.parse(stored);
}

/** Whether a class has said they aren't here. */
export function wasCounted(stored: unknown): boolean {
  return readStory(stored).some(({ step }) => step === "away");
}

type Said = { choice: StoryStep["choice"]; isUnread: boolean };

type Standing = {
  announced: StoryStep["choice"];
  /** The last thing each adult said. */
  answers: ReadonlyMap<string, Said>;
  /** Words that may be about something else, or that came after it was closed. */
  hasUnread: boolean;
  isAlarm: boolean;
  isClosed: boolean;
  isExplained: boolean;
  isSeen: boolean;
  /** There was an alarm when the class saw them, so it's there again if that was wrong. */
  wasAlarm: boolean;
};

const START: Standing = {
  announced: null,
  answers: new Map(),
  hasUnread: false,
  isAlarm: false,
  isClosed: false,
  isExplained: false,
  isSeen: false,
  wasAlarm: false,
};

function addAnswer(so: Standing, step: StoryStep): Standing {
  const { choice, isUnread = false, isUnsure = false, personId } = step;

  if (isUnsure) {
    return { ...so, hasUnread: true };
  }

  const adultId = personId ?? "";
  const said: Said = { choice: choice ?? so.answers.get(adultId)?.choice ?? null, isUnread };
  // "Ill at home" about someone a class has in the room can't both be right.
  const isNews = so.isClosed && (isUnread || (so.isSeen && choice === "sick"));

  return {
    ...so,
    answers: new Map([...so.answers, [adultId, said]]),
    hasUnread: so.hasUnread || isNews,
  };
}

function addAway(so: Standing, { isCorrection = false, lastSeenAt }: StoryStep): Standing {
  if (lastSeenAt) {
    return START;
  }

  return isCorrection
    ? { ...START, announced: so.announced, answers: so.answers }
    : { ...so, isExplained: false };
}

function addStep(so: Standing, step: StoryStep): Standing {
  switch (step.step) {
    case "alarm":
      return { ...so, isAlarm: true };
    case "announced":
      return { ...so, announced: step.choice ?? "other" };
    case "answered":
      return addAnswer(so, step);
    case "away":
      return addAway(so, step);
    case "explained":
      return { ...so, isExplained: true };
    case "found":
    case "here":
      return {
        ...so,
        hasUnread: false,
        isAlarm: false,
        isClosed: true,
        isSeen: so.isSeen || step.step === "here",
        wasAlarm: so.wasAlarm || so.isAlarm,
      };
    case "calling":
    case "reached":
    case "told":
      return so;
    default:
      return step.step satisfies never;
  }
}

/** Adults may contradict each other, so the worst thing anybody said is what counts. */
function getReason({ announced, answers, isClosed, isExplained }: Standing): string | null {
  if (isClosed) {
    return null;
  }

  if (answers.size === 0) {
    // As below: they aren't coming later once the school knows why.
    return announced === "later" && isExplained ? null : (announced ?? null);
  }

  const said = new Set([...answers.values()].map(({ choice }) => choice ?? "unknown"));

  if (said.has("unknown")) {
    return null;
  }

  if (!said.has("later")) {
    return "sick";
  }

  // Once the school knows why, nobody waits for them to come later.
  return isExplained ? null : "later";
}

function getState(so: Standing): Absence["state"] {
  const said = [...so.answers.values()];

  if (so.isAlarm) {
    return "alarm";
  }

  if (so.hasUnread) {
    return "toRead";
  }

  if (so.isClosed) {
    return "closed";
  }

  if (said.some(({ choice, isUnread }) => isUnread || choice === "unknown")) {
    return "toRead";
  }

  if (said.length > 0 || so.isExplained) {
    return "explained";
  }

  return so.announced ? "announced" : "asked";
}

/** Whoever hasn't answered is asked until somebody says why, and through an alarm: they may know where the child is. */
function isStillAsking({ announced, answers, isAlarm, isClosed, isExplained }: Standing): boolean {
  const said = [announced, ...[...answers.values()].map(({ choice }) => choice)];
  const isSettled = said.some((choice) => choice && choice !== "unknown");
  return isAlarm || (!isClosed && !isExplained && !isSettled);
}

export type AbsenceCase = {
  isAsking: boolean;
  /** Somebody wrote where they are or a class had them, whatever the family said since. */
  isClosed: boolean;
  isExplained: boolean;
  /** Its story was deleted. What it came to stays, and nothing changes it anymore. */
  isForgotten: boolean;
  isSeen: boolean;
  reason: string | null;
  state: Absence["state"];
  story: StoryStep[];
  wasAlarm: boolean;
};

type Stored = Pick<Absence, "reason" | "state" | "story">;

export function readCase({ reason, state, story: stored }: Stored): AbsenceCase {
  const story = readStory(stored);
  const so = story.reduce((standing, step) => addStep(standing, step), START);
  const { isClosed, isExplained, isSeen, wasAlarm } = so;
  const isForgotten = story.length === 0;

  return {
    isAsking: !isForgotten && isStillAsking(so),
    isClosed,
    isExplained,
    isForgotten,
    isSeen,
    reason: isForgotten ? reason : getReason(so),
    state: isForgotten ? state : getState(so),
    story,
    wasAlarm,
  };
}
