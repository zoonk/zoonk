import { type PlaceWords } from "@/components/contracts/contract-places";
import { type PeopleWords } from "@/components/contracts/contract-words";
import { countryName } from "@/lib/country-name";
import { formatCount } from "@/lib/format";
import { type CustomerNeed, type SchoolCustomer } from "@zoonk/core/schools/staff/customer-row";
import { MS_PER_DAY } from "@zoonk/utils/date";

export const STUDENTS: PeopleWords = { many: "Students", one: "student" };
export const SCHOOLS: PlaceWords = { many: "schools", one: "school", title: "Schools" };

const COUNTRY_CODE = 2;

/** "Brazil", for a school in any region of it. */
export function countryOf(place: string): string {
  return countryName(place.slice(0, COUNTRY_CODE));
}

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

export function describeNeed(need: CustomerNeed): string {
  switch (need.kind) {
    case "asked":
      return `Asked to talk ${daysAgo(need.since)}`;

    case "confirm":
      return "To be confirmed";

    case "ended":
      return `Ended ${formatCount(need.days, "day")} ago`;

    case "endsSoon":
      return `Ends ${inDays(need.days)}`;

    case "late":
      return `Payment ${formatCount(need.days, "day")} late`;

    case "letIn":
      return `Asked to let students in ${daysAgo(need.since)}`;

    case "over":
      return `${formatCount(need.people, "student")} over`;

    case "trialEndsSoon":
      return `Trial ends ${inDays(need.days)}`;

    case "wantsIn":
      return `Asked to get in ${daysAgo(need.since)}`;

    // No default
  }
}

const STAGE_WORDS: Record<SchoolCustomer["stage"], string> = {
  active: "Active",
  asked: "Asked to talk",
  declined: "Declined",
  ended: "Ended",
  neverStarted: "Never started",
  none: "No plan",
  trial: "Trial",
  upcoming: "Not started",
};

export function describeStage(stage: SchoolCustomer["stage"]): string {
  return STAGE_WORDS[stage];
}
