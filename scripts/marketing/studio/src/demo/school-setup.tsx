"use client";

import { SchoolProviders } from "@/components/app/school-providers";
import { AiSettings as SchoolAiSettings } from "@/components/settings/ai-settings";
import { ConfirmSchool } from "@/components/setup/confirm-school";
import { PeopleFound } from "@/components/setup/people-found";
import { countTerms } from "@zoonk/core/schools/places/place-words";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { SchoolApp } from "./school-app";
import { toId, useCast, useSchoolPlace } from "./school-data";

const NORTHERN_YEAR = ["2026-08-17", "2027-06-11"] as const;
const SOUTHERN_YEAR = ["2027-02-08", "2027-12-17"] as const;

const COUNTS = { classes: 18, families: 731, known: 0, staff: 38, students: 412 };

const toPerson = (name: string, className: string) => ({
  birthDate: null,
  classes: [className],
  isHere: false,
  name,
});

const toEnd = (value: number) => ({ en: String(value) });

/** A class list that was read, with the only questions it left. */
export function ListRead() {
  const { language, place } = useSchoolPlace();
  const { look, same } = useCast();

  return (
    <SchoolProviders>
      <PeopleFound
        alone={false}
        importId={toId(1)}
        languages={[language]}
        school={look}
        schoolId={toId(1)}
        seen={{
          counts: COUNTS,
          doubts: {
            classes: [],
            emails: null,
            grades: [],
            noClass: 0,
            pair: null,
            rows: [],
            samePerson: same.map(([name, again], index) => {
              const className = ["3A", "8B"][index] ?? "";
              return { id: name, people: [toPerson(name, className), toPerson(again, className)] };
            }),
            sharedName: null,
          },
          grades: place.stages.flatMap(({ grades }) => grades),
          keepsRecords: true,
          left: 0,
          leftOut: [],
          state: "asking",
          undoUntil: null,
          unreadPhones: [],
        }}
      />
    </SchoolProviders>
  );
}

/** Beside the United States and Brazil, whose readers would see their own country twice. */
const ELSEWHERE: Readonly<Record<string, string>> = { en: "GB-ENG", pt: "PT" };

/** The same in a country whose curriculum isn't here yet. */
export function RulesElsewhere() {
  return <OwnRules code={ELSEWHERE[useAppLocale()]} />;
}

/** What the reader's own country says of a school, each line open to change. */
export function OwnRules({ code }: { code?: string }) {
  const t = useExtracted("schoolDemo");
  const { language, name, place, words } = useSchoolPlace(code);
  const grades = place.stages.flatMap((stage) => stage.grades);
  const { look, schoolName } = useCast();
  const [starts, ends] = place.code === "BR" ? SOUTHERN_YEAR : NORTHERN_YEAR;
  const [terms] = place.terms;
  const scale = place.scales.findLast(({ kind }) => kind === "number");

  return (
    <SchoolProviders>
      <ConfirmSchool
        school={look}
        schoolId={toId(1)}
        start={{
          allGrades: grades,
          curricula: [t("Your official curriculum")],
          ends,
          grades,
          isDone: false,
          kind: "school",
          languages: [language],
          name: schoolName,
          place: place.code === "default" ? "GH" : place.code,
          prepared: true,
          scale: scale?.kind === "number" ? { from: toEnd(scale.min), to: toEnd(scale.max) } : null,
          starts,
          terms: terms?.count ?? 0,
          town: null,
        }}
        terms={terms ? countTerms({ count: terms.count, language, words }) : name({})}
      />
    </SchoolProviders>
  );
}

/** What AI may do as a school finds it on its first day, and what it never does. */
export function AiSettings() {
  const t = useExtracted("schoolDemo");
  const { language, place } = useSchoolPlace();

  return (
    <SchoolApp at="/settings" who="principal">
      <PlaceChildPage
        back={{ href: "#", label: t("Settings") }}
        className="gap-9"
        measure="column"
        title={t("Artificial intelligence")}
      >
        <SchoolAiSettings
          schoolId={toId(1)}
          settings={{
            hasLessons: true,
            languages: [language],
            law: null,
            mayTellFamilies: false,
            stages: place.stages.map(({ grades, key, name }) => ({
              grades: grades.map((grade) => ({
                help: "off" as const,
                key: grade.key,
                most: "on" as const,
                name: grade.name,
              })),
              key,
              name,
            })),
            toldAboutReading: null,
            tools: {
              comments: false,
              handwriting: false,
              messages: true,
              plansAndTests: true,
              questions: true,
              readAloud: false,
              writing: false,
            },
          }}
        />
      </PlaceChildPage>
    </SchoolApp>
  );
}
