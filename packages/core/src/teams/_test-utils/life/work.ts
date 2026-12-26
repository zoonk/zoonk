import { MS_PER_DAY } from "@zoonk/utils/date";
import { type Kind } from "./work-world";

/** Something a company asked our AI for. All costs are what we charge for it, in cents of a dollar. */
export type Work = {
  about: string;
  /** The moment it began. */
  began: number;
  /** What of its calls is on a bill. */
  billed: number;
  /** All its calls so far, whoever pays for them. */
  cents: number;
  /** The day it failed, or that our job gave up on it. */
  failedOn: string | null;
  holdId: string;
  /** It's there, it failed, or our job gave up on it. Nothing is set aside for it anymore. */
  isDone: boolean;
  /** Its calls wait for it to be there. */
  isWaiting: boolean;
  kind: Kind;
  /** The plan that pays for it, and no other does. */
  plan: string;
};

/** A run that goes on for more than a day is dead, and nobody says how it ended. */
export const isDead = ({ began, isDone }: Work): boolean =>
  !isDone && Date.now() - began > MS_PER_DAY;
