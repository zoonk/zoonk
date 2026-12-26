import "server-only";
import { cacheLife } from "next/cache";
import { findOurTrainings } from "./our-trainings";

/**
 * By card, with the languages each course is whole in. For the public pages, which say "ready" of these
 * alone: they find out about a new one within a day.
 */
export async function listReadyLaws(): Promise<Record<string, readonly string[]>> {
  "use cache";
  cacheLife("days");

  const ours = await findOurTrainings();
  return Object.fromEntries([...ours].map(([cardId, { languages }]) => [cardId, languages]));
}
