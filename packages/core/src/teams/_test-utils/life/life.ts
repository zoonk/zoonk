import { type ModelCard } from "../model-plans";
import { type Turn } from "../plan-steps";
import { type Brand } from "./brand-beside";
import { type LifeModel, type Said } from "./life-model";
import { type LifeWorld } from "./life-world";
import { type Country } from "./places";
import { type Work } from "./work";

/** What isn't ours, which each test file puts in our code's way: Stripe, and what the bank says a dollar is. */
export type Outside = { client: Record<string, unknown>; usdRate: string };

export type Life = {
  /** A company with a public page beside it, from the first time it asks our AI for something. */
  brand: Brand | null;
  country: Country;
  /** Ours, until its first bill is paid or our team gives it a contract. */
  hasCeiling: boolean;
  hearPauses: () => void;
  /** Our jobs have something to find. */
  isDirty: boolean;
  /** Lists somebody agreed to that our job still has to move, by the name of the step that brought each. */
  lists: Map<string, { id: string; isMoving: boolean }>;
  /** The most its AI may cost each month, in its own cents. */
  limit: number | null;
  model: LifeModel;
  outside: Outside;
  /** The last day our job stored what the bank says a dollar is. While it's down, that doesn't move. */
  ratedOn: string;
  /** A payment page its owner left open, and when. */
  page: { at: Date; count: number } | null;
  moveList: (name: string) => Promise<void>;
  /** Its last bills that Stripe couldn't charge, each with the months on it, and what our side knows of that. */
  owed: Map<string, { isKnown: boolean; months: string[] }>;
  /** Our team paused its card in Stripe, and nothing told us. */
  unheardPause: { card: ModelCard; from: string; through: string; to: string | null } | null;
  /** All it ever asked our AI for, by the name of the step. */
  works: Map<string, Work>;
  world: LifeWorld;
};

/** What the older steps about a plan take. */
export const turnOf = ({ model, world }: Life) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- They read these two and nothing else of it.
  ({ model: model.plan, world }) as unknown as Turn;

/** What a press answered, as the model says it. A refusal has a reason, and which one is the page's to show. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One that's another word fails where it's compared.
export const saidOf = ({ status }: { status: string }): Said => status as Said;
