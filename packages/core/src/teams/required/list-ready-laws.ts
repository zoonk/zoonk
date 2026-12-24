import "server-only";
import { cacheLife } from "next/cache";
import { findOurTrainings } from "./our-trainings";

/**
 * The laws whose course anybody can be offered today, by card, with the languages it's whole in. For the public
 * pages, which say "ready" of these alone: they find out about a new one within a day.
 */
export async function listReadyLaws(): Promise<Record<string, readonly string[]>> {
  "use cache";
  cacheLife("days");

  const ours = await findOurTrainings();
  return Object.fromEntries([...ours].map(([cardId, { languages }]) => [cardId, languages]));
}
