"use client";

import { RequiredList } from "@/components/required/required-list";
import { readWords } from "@/lib/laws";
import { getWayTaught } from "@zoonk/core/requirements/course-hours";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { getLawDates } from "@zoonk/core/teams/required/law-dates";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { ADDRESS, TODAY, TeamPage } from "./team-frame";
import { FINCH_HOME, MAYA } from "./team-people";

/** The day the next of them have it by. */
const DAY = "2027-01-15";

const YEAR = 12;

type ListProps = ComponentProps<typeof RequiredList>;
type Place = Parameters<typeof getLawDates>[1]["place"];
type Trained = { all: number; card: string; done: number };

function toTraining({ all, card: cardId, done }: Trained, place: Place) {
  const card = findLawCard(cardId);

  if (!card) {
    throw new Error(`No law card ${cardId}`);
  }

  const { everyMonths, isCompanysChoice } = getLawDates(card, { place });

  return {
    row: {
      all,
      cardId,
      changesOn: card.changes?.find(({ since }) => since > TODAY)?.since ?? null,
      done,
      // Where the law leaves it to the company, this one asks for it every year.
      everyMonths: isCompanysChoice ? YEAR : everyMonths,
      id: cardId,
      isCompanysChoice: false,
      isOrdered: card.basis === "law",
      isWaiting: false,
      taught: getWayTaught(card, { place }),
    },
    title: card.name,
  };
}

function toReady(card: string): ListProps["laws"][number] {
  return {
    cardId: card,
    everyMonths: null,
    isCompanysChoice: true,
    isOrdered: false,
    isUnsure: false,
    taught: "here",
    trainingId: null,
  };
}

/** A company's list in one place, with the names and the laws its cards give. Everybody in it is made up. */
function RequiredPlace({
  company,
  laws,
  person,
  place,
  ready,
}: {
  company: { color: string; name: string };
  laws: readonly Trained[];
  person: string;
  place: Place;
  /** Written and not on their list, by their cards. */
  ready: readonly string[];
}) {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();

  return (
    <TeamPage
      action={
        <Button icon={<PlusIcon aria-hidden="true" />} size="sm" variant="outline">
          {t("Add")}
        </Button>
      }
      at="required"
      company={company}
      person={{ ...MAYA, name: person }}
      title={t({
        description: "The page of training a law or the company makes everybody do.",
        message: "Required",
      })}
    >
      <RequiredList
        company={ADDRESS}
        laws={ready.map((card) => toReady(card))}
        next={{ day: DAY, people: Math.max(...laws.map(({ all, done }) => all - done)) }}
        sent={0}
        today={TODAY}
        trainings={laws.map((law) => {
          const { row, title } = toTraining(law, place);
          return { ...row, title: readWords(title, locale) };
        })}
      />
    </TeamPage>
  );
}

export function RequiredBrazil() {
  return (
    <RequiredPlace
      company={{ color: "#b4501e", name: "Móveis Araucária" }}
      laws={[
        { all: 212, card: "br-harassment", done: 198 },
        { all: 212, card: "br-personal-data", done: 212 },
        { all: 36, card: "br-machines", done: 31 },
        { all: 14, card: "br-heights", done: 11 },
        { all: 18, card: "br-safety-basics", done: 18 },
        { all: 9, card: "br-forklifts", done: 9 },
      ]}
      person="Luiza Prado"
      place={{ country: "BR" }}
      ready={[]}
    />
  );
}

export function RequiredStates() {
  return (
    <RequiredPlace
      company={FINCH_HOME}
      laws={[
        { all: 148, card: "us-harassment-new-york", done: 141 },
        { all: 41, card: "us-shop-violence-new-york", done: 41 },
        { all: 9, card: "us-forklifts", done: 9 },
      ]}
      person={MAYA.name}
      place={{ country: "US", region: "NY" }}
      ready={["us-phishing-cards", "us-customer-data", "us-ai-at-work"]}
    />
  );
}

export function RequiredEurope() {
  return (
    <RequiredPlace
      company={{ color: "#2f4b8f", name: "Lindenhof Möbel" }}
      laws={[
        { all: 96, card: "eu-ai-at-work", done: 88 },
        { all: 120, card: "eu-personal-data", done: 120 },
        { all: 64, card: "eu-office-safety", done: 61 },
      ]}
      person="Greta Vogel"
      place={{ country: "DE" }}
      ready={["eu-phishing", "eu-corruption"]}
    />
  );
}

export function RequiredKingdom() {
  return (
    <RequiredPlace
      company={{ color: "#5a3d8a", name: "Harrow & Pine" }}
      laws={[
        { all: 85, card: "gb-fire", done: 79 },
        { all: 85, card: "gb-safety-basics", done: 85 },
        { all: 32, card: "gb-screens", done: 30 },
        { all: 6, card: "gb-first-aid", done: 6 },
        { all: 7, card: "gb-forklifts", done: 7 },
      ]}
      person="Isla Brennan"
      place={{ country: "GB", region: "ENG" }}
      ready={[]}
    />
  );
}
