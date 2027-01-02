import { AMERICAS } from "./americas";
import { ASIA_PACIFIC } from "./asia-pacific";
import { type CountryHelp, type HelpLine } from "./help-line";
import { REST_OF_EUROPE } from "./rest-of-europe";
import { WESTERN_EUROPE } from "./western-europe";

/** Helplines in over 175 countries, checked by each one. It closes every list, and is the whole list elsewhere. */
export const HELP_ANYWHERE: HelpLine = {
  call: null,
  name: "Find A Helpline",
  url: "https://findahelpline.com/",
};

/**
 * Every page here was opened and its number read on it on December 23, 2026. Do the same before
 * changing one. Emergency numbers are GOV.UK's travel advice for each country, and 112 in the
 * European Union.
 */
export const HELP_LINES: Readonly<Record<string, CountryHelp>> = {
  ...AMERICAS,
  ...ASIA_PACIFIC,
  ...REST_OF_EUROPE,
  ...WESTERN_EUROPE,
};
