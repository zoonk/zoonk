"use client";

import { LawList } from "@/components/required/law-list";
import { RequirementView } from "@/components/required/requirement";
import { RequirementMenu } from "@/components/required/requirement-menu";
import { readWords } from "@/lib/read-words";
import { listWorkHere } from "@zoonk/core/requirements/laws-here";
import { listDuties } from "@zoonk/core/teams/required/_utils/duties";
import { readLaw } from "@zoonk/core/teams/required/_utils/read-law";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { ADDRESS, TODAY, toId } from "./team-day";
import { TeamChildPage } from "./team-frame";
import { OUR_LAWS, SHOP_WORK, listSections, useLaws, useMainLaw } from "./team-local";
import { FINCH_HOME, INITIALS, MAYA } from "./team-people";

type Required = ComponentProps<typeof RequirementView>["required"];

function useRequiredTitle(): string {
  const t = useExtracted("teamDemo");

  return t({
    description: "The page of training a law or the company makes everybody do.",
    message: "Required",
  });
}

function useLawsTitle(): string {
  const t = useExtracted("teamDemo");

  return t({
    description:
      "Title of the page that lists the trainings the laws of a company's place ask for, by what its people do.",
    message: "What does the law ask of you?",
  });
}

export function RequiredLibrary() {
  const { place, taken } = useLaws();
  const region = place.region ?? null;
  const here = { country: place.country, region };
  const title = useLawsTitle();

  return (
    <TeamChildPage at="required" back={useRequiredTitle()} person={MAYA} title={title}>
      <LawList
        company={ADDRESS}
        facts={{
          ...FINCH_HOME,
          ...here,
          city: null,
          languages: ["en"],
          timeZone: "UTC",
          work: [...SHOP_WORK],
        }}
        list={{
          asksRegion: false,
          isElsewhere: false,
          place: here,
          sections: listSections(place, taken),
          work: [...SHOP_WORK],
          workHere: listWorkHere(place).map((activity) => ({ activity, picture: null })),
        }}
      />
    </TeamChildPage>
  );
}

const TRAINED = { all: 148, done: 141 };

const DAY = "2027-01-15";

const MISSING = [
  "Aisha Bello",
  "Carla Mendes",
  "Daniel Cho",
  "Elena Petrova",
  "Grace Osei",
  "Hugo Silva",
  "Paula Reyes",
];

function useRequired(): Required {
  const locale = useAppLocale();
  const card = useMainLaw();
  const { done, place } = useLaws();
  const today = new Date(TODAY);
  const law = { card, reader: { place } };
  const ticks = Object.fromEntries(done.map((id) => [id, { byId: toId(1), on: TODAY }]));

  return {
    ...TRAINED,
    ...readLaw(card, { ours: OUR_LAWS, reader: law.reader }),
    canPickOther: true,
    changesOn: card.changes?.[0]?.since ?? null,
    classFields: [],
    covered: [],
    duties: listDuties({
      coverage: TRAINED,
      law,
      names: [{ id: toId(1), name: MAYA.name }],
      part: { inOthers: {}, ticks, words: {} },
      today,
    }),
    everyMonths: 12,
    groups: [],
    id: toId(1),
    isGiven: true,
    isInPerson: false,
    isOwnCourse: false,
    isReady: true,
    languages: ["en"],
    lawGiving: null,
    lawSchedule: null,
    loose: [],
    missing: MISSING.map((name, index) => ({
      dueOn: DAY,
      excused: null,
      groupIds: [],
      hasStarted: false,
      id: toId(index + 1),
      left: null,
      look: INITIALS,
      name,
      workId: toId(index + 1),
    })),
    missingNeeds: [],
    notForHere: null,
    part: {
      answerer: null,
      otherAnswerer: null,
      policy: null,
      words: {},
      worksAt: { city: null, country: "US", region: "NY", work: [] },
    },
    picture: null,
    recorded: 0,
    remind: { dueOn: DAY, people: [] },
    saidGroups: [],
    selfId: null,
    takesClass: false,
    title: readWords(card.name, locale),
    today,
    untaughtIds: [],
    words: null,
  };
}

export function RequiredCourse() {
  const t = useExtracted("teamDemo");
  const required = useRequired();

  return (
    <TeamChildPage
      actions={
        <>
          <Button icon={<DownloadIcon aria-hidden="true" />} size="bar" variant="outline">
            {t("Proof")}
          </Button>
          <RequirementMenu
            company={ADDRESS}
            course={required}
            hasLessons
            picked={null}
            schedules={[]}
            today={required.today}
          />
        </>
      }
      at="required"
      back={useRequiredTitle()}
      person={MAYA}
      title={required.title}
    >
      <RequirementView
        company={ADDRESS}
        color={FINCH_HOME.color}
        cost={null}
        required={required}
        runs
        shown={{ count: MISSING.length, search: "", team: null }}
      />
    </TeamChildPage>
  );
}
