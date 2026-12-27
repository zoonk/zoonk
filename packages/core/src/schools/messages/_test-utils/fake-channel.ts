import { type Channel, type OutgoingMessage, type SendOutcome } from "../channels/channel";
import { type SendingChannel } from "../plan-delivery";

const NAME_LENGTH = 8;

export type Sent = OutgoingMessage & { address: string; kind: SendingChannel };

type Answer = SendOutcome | "diesAfter" | "diesBefore";

/**
 * A provider that takes messages and can be told how the next ones go. `diesBefore` and `diesAfter` are our own
 * worker stopping: before the provider heard, and after it did but before we wrote that down.
 */
export function makeFakeChannel(kind: SendingChannel, { canLookUp = false } = {}) {
  const sent: Sent[] = [];
  const answers = new Map<string, Answer[]>();
  const writtenBack: { address: string; words: string }[] = [];

  const channel: Channel = {
    kind,
    ...(canLookUp && {
      lookUp: async ({ url }) => {
        const found = sent.find((message) => message.url.includes(url));

        return found
          ? { providerId: `sid-${url.slice(0, NAME_LENGTH)}`, result: "sent" }
          : { result: "unknown" };
      },
    }),
    send: async (message) => {
      const answer = answers.get(message.address)?.shift();

      if (answer === "diesBefore") {
        throw new Error("The worker was killed");
      }

      if (answer === undefined || answer === "diesAfter" || answer.result === "sent") {
        sent.push({ ...message, kind });
      }

      if (answer === "diesAfter") {
        throw new Error("The worker was killed");
      }

      return answer ?? { providerId: `sid-${sent.length}`, result: "sent" };
    },
    writeBack: async (words) => {
      writtenBack.push(words);
      return { providerId: null, result: "sent" };
    },
  };

  const to = (address: string) => sent.filter((message) => message.address === address);

  return {
    channel,
    /** The code in the last one to this address. */
    codeTo: (address: string) => /\d{6}/u.exec(to(address).at(-1)?.title ?? "")?.[0] ?? "",
    /** How the next ones to this address go, in order. After them, it takes everything. */
    next: (address: string, ...how: Answer[]) => answers.set(address, how),
    sent,
    to,
    writtenBack,
  };
}

export type FakeChannel = ReturnType<typeof makeFakeChannel>;
