"use client";

import { RequiredList } from "@/components/required/required-list";
import { readWords } from "@/lib/read-words";
import { getClock } from "@zoonk/core/requirements/clocks";
import { getWayTaught } from "@zoonk/core/requirements/course-hours";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ADDRESS, TODAY } from "./team-day";
import { TeamPage } from "./team-frame";
import { listSections, useEuropeanPlace } from "./team-local";
import { FINCH_HOME, MAYA } from "./team-people";

const DAY = "2027-01-15";

const YEAR = 12;

type Place = Parameters<typeof getClock>[1]["place"];
type Trained = { all: number; card: string; done: number };

function toTraining({ all, card: cardId, done }: Trained, place: Place) {
  const card = findLawCard(cardId);

  if (!card) {
    throw new Error(`No law card ${cardId}`);
  }

  const { everyMonths, monthsAtFirst, often } = getClock(card, { place });

  return {
    row: {
      all,
      cardId,
      changesOn: card.changes?.find(({ since }) => since > TODAY)?.since ?? null,
      done,
      // Where the law leaves it to the company, this one asks for it every year.
      everyMonths: often === "companysChoice" ? YEAR : everyMonths,
      id: cardId,
      isGiven: true,
      isLaw: card.basis === "law",
      isWaiting: false,
      monthsAtFirst,
      often: "says" as const,
      picture: null,
      recorded: done,
      taught: getWayTaught(card, { place }),
    },
    title: card.name,
  };
}

function RequiredPlace({
  company,
  laws,
  person,
  place,
}: {
  company: { color: string; name: string };
  laws: readonly Trained[];
  person: string;
  place: Place;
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
        loose={[]}
        next={{
          day: DAY,
          isLate: false,
          people: Math.max(...laws.map(({ all, done }) => all - done)),
        }}
        sections={listSections(
          place,
          laws.map(({ card }) => card),
        )}
        sent={0}
        today={TODAY}
        trainings={laws.map((law) => {
          const { row, title } = toTraining(law, place);
          return { ...row, picture: null, title: readWords(title, locale) };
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
      place={{ country: "BR", region: "PR" }}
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
      place={useEuropeanPlace()}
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
    />
  );
}
