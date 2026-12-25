import { findMonth, getMonth } from "./model-calendar";
import { type PayEvery } from "./sent-contract";

export type ModelContract = {
  /** What a price has inside it each month, and null when AI is on the bill. */
  aiInside: number | null;
  /** Cents of AI by month. */
  aiUsed: Map<number, number>;
  closed: Set<number>;
  /** The last day that was agreed. */
  end: string;
  /** The last day our team chose. */
  endedOn: string | null;
  every: PayEvery;
  from: string;
  isTakenBack: boolean;
  name: string;
  /** Null to try it. */
  price: number | null;
  received: Map<string, string>;
  unit: "everyone" | "personMonth";
};

export type ModelCard = {
  aiUsed: Map<number, number>;
  /** The first day it's no longer on. The day Stripe ends it is still its own. */
  end: string | null;
  failsNext: boolean;
  /** The first day of the month it didn't pay, and the day we heard. */
  failedOn: string | null;
  heardOn: string | null;
  /** The day it was bought. */
  from: string;
  isCanceled: boolean;
  /** The last day whose hour came when the company closed, so no month begins after it. Null while it's open. */
  closedBy: string | null;
  /** The company closed while it was on, so it gives nothing since. */
  isClosed: boolean;
  /** In Stripe, and we heard, so nobody can change it anymore. */
  isEnded: boolean;
  /** Our team sees that it had one, also when its days were over by then. */
  isHeard: boolean;
  /**
   * The first day of the last month we heard of. Null before Stripe said it was paid: nobody gets in, and it's asked
   * for nothing when a contract takes its place before we hear.
   */
  knownFrom: string | null;
  method: string;
  paused: [from: string, to: string][];
};

export const newCard = (from: string, method: string): ModelCard => ({
  aiUsed: new Map(),
  closedBy: null,
  end: null,
  failedOn: null,
  failsNext: false,
  from,
  heardOn: null,
  isCanceled: false,
  isClosed: false,
  isEnded: false,
  isHeard: true,
  knownFrom: from,
  method,
  paused: [],
});

/** The first day of the month after the last one we heard of. */
export const getNextMonth = ({ from, knownFrom }: ModelCard) =>
  getMonth(from, findMonth(from, knownFrom ?? from).index + 1).from;
