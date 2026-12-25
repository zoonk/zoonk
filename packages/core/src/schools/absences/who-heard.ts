import { type Absence, type MessageDelivery, asc, type tables } from "@zoonk/db";
import { readTries } from "../messages/delivery-tries";
import { type MessageAsks, readAsks } from "../messages/message-asks";
import { readCase, readStory } from "./absence-story";

/** What a case takes to say who heard what. */
export const WITH_MESSAGES = {
  with: {
    messages: {
      orderBy: (row: typeof tables.schoolMessages) => [asc(row.createdAt), asc(row.id)],
      with: { deliveries: true },
    },
  },
} as const;

export type ToldCase = Pick<Absence, "reason" | "state" | "story"> & {
  messages: readonly {
    asks: unknown;
    createdAt: Date;
    deliveries: readonly Pick<
      MessageDelivery,
      "answeredAt" | "id" | "openedAt" | "personId" | "talkId" | "tries"
    >[];
    id: string;
  }[];
};

type Copy = ToldCase["messages"][number]["deliveries"][number];

/** One the provider never answered for may be on their phone. A bounce is on nobody's. */
function wasHeard({ answeredAt, openedAt, tries }: Copy): boolean {
  return (
    answeredAt !== null ||
    openedAt !== null ||
    readTries(tries).some(
      ({ result }) => result === null || result === "sent" || result === "unknown",
    )
  );
}

export type Heard = "away" | "here" | "left";

function toHeard(stored: unknown): Heard {
  const asks = readAsks(stored);

  if (asks?.kind === "arrived") {
    return "here";
  }

  return asks?.kind === "absence" && asks.news === "left" ? "left" : "away";
}

/** The last thing each adult heard about where the child is, by a message or on the phone. */
export function readLastHeard({ messages, story }: ToldCase): Map<string, Heard> {
  const written = messages.flatMap(({ asks, createdAt, deliveries }) =>
    deliveries
      .filter((copy) => wasHeard(copy))
      .map(({ personId }) => ({ at: createdAt, personId, said: toHeard(asks) })),
  );

  const steps = readStory(story);

  const called = steps.flatMap(({ adultId, at, step }, index) => {
    const away = steps.slice(0, index).findLast((one) => one.step === "away");
    const said = away?.lastSeenAt ? ("left" as const) : ("away" as const);
    return step === "reached" && adultId ? [{ at, personId: adultId, said }] : [];
  });

  const inOrder = [...written, ...called].toSorted((a, b) => a.at.getTime() - b.at.getTime());
  return new Map(inOrder.map(({ personId, said }) => [personId, said]));
}

/** An adult's newest copy says what an older one would. */
function isNewest({ absence, copy }: { absence: ToldCase; copy: Pick<Copy, "id" | "personId"> }) {
  const last = absence.messages
    .flatMap(({ deliveries }) => deliveries)
    .findLast(({ personId }) => personId === copy.personId);

  return last?.id === copy.id;
}

/** Whether one copy still has something to say that's true. */
export function isStillNews({
  absence,
  asks,
  copy,
}: {
  absence: ToldCase;
  asks: MessageAsks | null;
  copy: Pick<Copy, "id" | "personId">;
}): boolean {
  const { isAsking, isForgotten, isSeen } = readCase(absence);

  if (isForgotten || !isNewest({ absence, copy })) {
    return false;
  }

  if (asks?.kind === "arrived") {
    return isSeen;
  }

  // Whoever heard that the child is at school hears that it isn't so, whatever became of the case since.
  return asks?.kind === "absence" && (asks.news === null ? isAsking : !isSeen);
}
