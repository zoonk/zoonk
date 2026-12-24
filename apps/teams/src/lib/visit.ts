import "server-only";
import { getRequestPlace } from "@/lib/request-place";
import { matchNeed } from "@zoonk/core/teams/try/match-need";
import { type Visit, readVisit, toNeed } from "@zoonk/core/teams/try/tried";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { cookies } from "next/headers";
import { VISIT_COOKIE } from "./visit-cookie";

/** What this browser tried last. */
export async function getVisit(): Promise<Visit | null> {
  const sent = await cookies();
  return readVisit(sent.get(VISIT_COOKIE)?.value);
}

/**
 * What a sentence in an address opens. The browser remembers what a press already found; anything else opens only
 * when its own words say it, since opening an address never asks a model.
 */
export async function findVisit({
  locale,
  need: typed,
}: {
  locale: SupportedLocale;
  need: string | null;
}): Promise<{ need: string; visit: Visit | null }> {
  const [visit, place] = await Promise.all([getVisit(), getRequestPlace()]);
  const need = toNeed(typed ?? visit?.need ?? "");

  if (need === "" || visit?.need === need) {
    return { need, visit };
  }

  const tried = matchNeed({ locale, need, place: toLawPlace(place) });
  return { need, visit: tried && { need, tried } };
}

/** A city's own law names it as the card does, and a region we don't know is left out. */
export function toLawPlace({ city, country, region }: Awaited<ReturnType<typeof getRequestPlace>>) {
  return { country, ...(city && { city }), ...(region && { region }) };
}
