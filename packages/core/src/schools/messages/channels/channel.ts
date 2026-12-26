import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type SendingChannel } from "../plan-delivery";

/** What a family gets, by whatever way: the words in their language and one address to answer at. */
export type OutgoingMessage = {
  /** What the button says: "Answer". */
  action: string;
  /** The child it's about, for a channel whose words were approved ahead with a place for the name. */
  child: string | null;
  /** What a quick answer says, where a channel has buttons, with what comes back for each. */
  choices: readonly { label: string; payload: string }[];
  language: string;
  /** Our own name for this try, which comes back with what became of it. */
  reference: string;
  school: string;
  /** One line under everything that says how to stop these, and where a mail app's own button asks. */
  stop: { oneClickUrl: string; url: string; words: string };
  /** The first line, which names the child. */
  title: string;
  url: string;
  words: string;
};

/**
 * `busy` took nothing, so it's asked again. `gone` is an address nobody has. `unknown` is no answer, or one
 * that doesn't say whether it went: it's looked up or reported later, and never sent again. Two messages
 * about one missing child are worse than one phone call.
 */
export type SendOutcome =
  | {
      /** The number it really has, where a provider writes it another way than the school did. */
      phone?: string;
      providerId: string | null;
      result: "sent";
    }
  | {
      phone?: undefined;
      providerId?: undefined;
      result: "busy" | "gone" | "refused" | "returned" | "stopped" | "unknown";
    };

export type Channel = {
  kind: SendingChannel;
  /** Asks the provider what became of a try it never answered for. Not every one can say. */
  lookUp?: (tried: {
    address: string;
    at: Date;
    /** What's in its words and in no other message's. */
    url: string;
  }) => Promise<SendOutcome>;
  send: (message: OutgoingMessage & { address: string }) => Promise<SendOutcome>;
  /** A few words back to someone who just wrote to us, which only a phone's channel has. */
  writeBack?: (answer: { address: string; words: string }) => Promise<SendOutcome>;
};

export type ReportedResult = "gone" | "read" | "returned" | "sent" | "stopped";

/** What a provider tells us by itself. */
export type ProviderEvent =
  | {
      kind: "report";
      /** The number it really went to, where a provider says it. */
      phone?: string;
      reference: string;
      result: ReportedResult;
    }
  | {
      /** What they wrote by, which is how we write back. */
      channel: "text" | "whatsapp";
      /** What a button we sent carries. */
      choice: string | null;
      from: string;
      /** The provider's own name for it, the same each time it tells us. */
      id: string;
      kind: "reply";
      /** The provider's name for what they answered, when it says. */
      quotes: string | null;
      /** They asked us to stop, in the provider's own way of saying it. */
      stops: boolean;
      /** Where their recording is, when they answered by voice. */
      voice: string | null;
      words: string;
    };

/** Longer than a slow provider and shorter than the time after which a try counts as lost. */
export const PROVIDER_TIMEOUT_MS = 20_000;

const TOO_MANY = 429;
const SERVER_ERROR = 500;

/** Only a clear no is a no: after a server's own error, it may still have gone. */
export function readRefusal(status: number): SendOutcome {
  if (status === TOO_MANY) {
    return { result: "busy" };
  }

  return { result: status >= SERVER_ERROR ? "unknown" : "refused" };
}

/** Asks a provider. Null when nothing came back, which never says whether it got the message. */
export async function askProvider(
  url: string,
  request: RequestInit,
): Promise<{ body: unknown; response: Response } | null> {
  const { data, error } = await safeAsync(async () => {
    const response = await fetch(url, {
      ...request,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    // oxlint-disable-next-line zoonk/no-silent-catch -- One that answers with no JSON still said its status.
    const { data: body } = await safeAsync(async (): Promise<unknown> => response.json());
    return { body, response };
  });

  if (error) {
    logWarning("A message's provider didn't answer:", withoutPayload(error));
  }

  return data;
}
