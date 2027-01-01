import { type CatalogString } from "../strings.mts";
import { type Rule } from "./shared.mts";

/**
 * Catalog wording checks. `allowed` is where the
 * string may stay: the web's strings by the sources that use them, Apple's and Android's by their
 * catalog's file, since those list no sources. `allowedNote` lets a string through by what its
 * translator note says about who sees it, and `allowedText` by the string itself, each with why.
 */
type CatalogRule = Rule & {
  allowed?: RegExp;
  allowedNote?: RegExp;
  allowedText?: readonly { reason: string; text: RegExp }[];
  id: string;
  text: RegExp;
};

const NAMES_PLANS =
  /(?:^|\/)(?:pricing|subscription|subscribe)[^/]*(?:\/|$)|Subscriptions\.xcstrings$|strings_subscription\.xml$|^scripts\/marketing\/studio\/src\/app\/\[lang\]\/demo\/store\/page\.tsx$/u;

export const CATALOG_RULES = [
  {
    id: "subscribe",
    name: 'Paying isn\'t "Subscribe"',
    question:
      'An action that leads to paying reads "Subscribe", and a sentence says "subscribe": never "See Plus", "See plans", "Get Plus" or "Upgrade".',
    role: "design",
    text: /\b(?:see plus|see plans|get plus|try plus|go plus|view plans|upgrade)\b/iu,
  },
  {
    allowed: NAMES_PLANS,
    allowedNote: /\bsubscribers\b/iu,
    id: "planName",
    name: "Plan's name outside pricing",
    question:
      "Learners don't know what Plus is. A paid feature looks like any other (no badge, no card announcing it) and its gate says \"Subscribe\"; the plan's name appears only where plans are compared, in store screenshots of paid features, or in a string whose translator note says only subscribers see it.",
    role: "design",
    text: /\bPlus\b(?! sign)/u,
  },
  {
    allowedNote: /\bno Skip beside it\b/iu,
    id: "noneOption",
    name: "None option beside Skip",
    question:
      'Skip is the "none" answer: a step that has Skip doesn\'t also offer "None of these" or "Nothing to add".',
    role: "design",
    text: /^(?:none of (?:these|the above)|nothing (?:to add|else))\.?$/iu,
  },
  {
    id: "challenge",
    name: "The Trickster isn't a challenge",
    question:
      'The fight that ends a stage is the Trickster\'s ("Beat the Trickster", "Fights won"), and anything else goes by what it is ("Call", "Mock exam"): never "challenge".',
    role: "design",
    text: /\bchallenges?\b/iu,
  },
  {
    allowedText: [
      {
        reason:
          "A verdict on the learner's answers: it names what they got wrong so they can learn it, never a day or a debt.",
        text: /^Missed(?:: .*)?$|\bwas missed\b|\bmissed (?:\S+ )*?(?:questions?|links?)\b|\b(?:questions|what) you missed\b|\b(?:why|reason) you missed it\b/iu,
      },
      {
        reason: "A scene a language lesson teaches, not the learner's own first day of a plan.",
        text: /\bfirst day at work\b/iu,
      },
      {
        reason: "What lies under something (the rule behind it), not a learner falling behind.",
        text: /\bbehind it\b/iu,
      },
      {
        reason:
          "We may have cut the recording short: the miss is ours, and the learner just says it again.",
        text: /^We may have missed the start\b/iu,
      },
      {
        reason:
          "A mock exam runs on the real exam's clock, its breaks included, and this names that clock.",
        text: /^(?:Break )?time left\b/iu,
      },
      {
        reason:
          "The remaining mind map or call allowance tells learners how much they can still use.",
        text: /^(?:\{time\} left today$|(?:%\S+|\{count, plural, one \{#) left today\b)/iu,
      },
      {
        reason: "When a job or a course somebody had ended, in the fields of their own page.",
        text: /^End date$/u,
      },
      {
        reason:
          "Counts the days the learner studied: what they did, never a schedule they kept or missed.",
        text: /^(?:Your study days, lessons finished\b|Your belt, Energy, study days\b|%\S+ study days in the past\b)/iu,
      },
    ],
    id: "noDebtWords",
    name: "Nothing owed",
    question:
      'No screen, reminder or email reports a debt, a miss or a shortfall, or names the dated plan it came from: say what comes next ("Next up: Fractions") and lead a result with what was earned (.agents/skills/zoonk-design/references/words.md#nothing-owed).',
    role: "design",
    text: /\b(?:behind|missed|miss(?:es|ing)? a day|catch(?:es|ing)? up|caught up|up to date|needs? adjusting|date passed|days? ahead|rest days?|days? off|end date|finish by|study days|time left|left today|done for (?:today|now)|stop for today|welcome back|lessons from earlier days|short of|below the minimum|your days|each day's|plan (?:every|each) day|time you have each day|daily time|with dates|first day|half a day|goal and your date|plan up to|practiced? every (?:other )?week)\b|\bevery week \(recommended\)|\b(?:min(?:ute)?s?|hours?)\}*\s+a day\b|\{time\}\s+a day\b/iu,
  },
] as const satisfies readonly CatalogRule[];

export type CatalogRuleId = (typeof CATALOG_RULES)[number]["id"];

/** A rule fails the check on a platform once that platform's catalogs hold none of its matches. */
export const SWITCHED_ON: Record<"web" | "apple" | "android", CatalogRuleId[]> = {
  android: ["challenge", "noDebtWords"],
  apple: ["challenge", "noDebtWords"],
  web: ["subscribe", "planName", "noneOption", "challenge", "noDebtWords"],
};

function allowedHere(rule: CatalogRule, path: string, string: CatalogString) {
  if (
    rule.allowedNote?.test(string.note) ||
    rule.allowedText?.some(({ text }) => text.test(string.text))
  ) {
    return true;
  }

  if (!rule.allowed) {
    return false;
  }

  return string.sources.length > 0
    ? string.sources.every((source) => rule.allowed?.test(source))
    : rule.allowed.test(path);
}

export function catalogRulesBroken(path: string, string: CatalogString): CatalogRule[] {
  return CATALOG_RULES.filter(
    (rule: CatalogRule) => rule.text.test(string.text) && !allowedHere(rule, path, string),
  );
}
