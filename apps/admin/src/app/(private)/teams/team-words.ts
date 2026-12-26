import { type PlaceWords } from "@/components/contracts/contract-places";
import { type PeopleWords } from "@/components/contracts/contract-words";
import { formatCount } from "@/lib/format";
import { type TeamsCustomer, type TeamsNeed } from "@zoonk/core/teams/staff/customer-row";
import { MS_PER_DAY } from "@zoonk/utils/date";

export const PEOPLE: PeopleWords = { many: "People", one: "person" };
export const PLACES: PlaceWords = { many: "companies", one: "company", title: "Companies" };

function daysAgo(since: Date): string {
  const days = Math.floor((Date.now() - since.getTime()) / MS_PER_DAY);

  if (days < 1) {
    return "today";
  }

  return days === 1 ? "yesterday" : `${days} days ago`;
}

function inDays(days: number): string {
  if (days === 0) {
    return "today";
  }

  return days === 1 ? "tomorrow" : `in ${days} days`;
}

export function describeNeed(need: TeamsNeed): string {
  switch (need.kind) {
    case "aiNearCeiling":
      return "Close to our AI ceiling";
    case "aiPaused":
      return "AI paused at our ceiling";
    case "alone":
      return "Made a course, alone so far";
    case "closedOwnerless":
      return "Closed, nobody owns it";
    case "asked":
      return `Asked to talk ${daysAgo(need.since)}`;
    case "cardFailed":
      return `Card failed ${formatCount(need.days, "day")} ago`;
    case "ended":
      return `Contract over ${formatCount(need.days, "day")} ago`;
    case "endsSoon":
      return `Ends ${inDays(need.days)}`;
    case "late":
      return need.days === 0
        ? "Payment failed today"
        : `Payment ${formatCount(need.days, "day")} late`;
    case "ownerless":
      return "Nobody owns it";
    case "over":
      return `${need.people.toLocaleString("en")} more people than agreed`;
    case "trialEndsSoon":
      return `Trial ends ${inDays(need.days)}`;
    default:
      return need satisfies never;
  }
}

const STAGE_WORDS: Record<TeamsCustomer["stage"], string> = {
  active: "Active",
  asked: "Asked to talk",
  declined: "Declined",
  ended: "Ended",
  none: "No plan",
  takenBack: "Taken back",
  trial: "Trial",
  upcoming: "Not started",
};

export function describeStage(stage: TeamsCustomer["stage"]): string {
  return STAGE_WORDS[stage];
}
