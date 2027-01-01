"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { HomeQueue } from "@/components/home/home-queue";
import { TakeOne } from "@/components/home/take-one";
import { LibrarySearch } from "@/components/library/library-search";
import { readWords } from "@/lib/read-words";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { type TodayItem } from "@zoonk/core/teams/today/see-today";
import { AllowanceProvider } from "@zoonk/learn/_components/allowance-context";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { GoalEntry } from "@zoonk/learn/onboarding/entry/goal-entry";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { OnboardingFrame, OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { LearnShell, LearnShellContent, LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { ADDRESS, TODAY } from "./team-day";
import { TeamChildPage, TeamPage } from "./team-frame";
import { useBillCurrency, useMainLaw } from "./team-local";
import { FINCH_HOME, MAYA, OMAR } from "./team-people";

const ignore = () => null;

const [REFUNDS, LAW, WOODS, VAN, CUSTOMERS] = [
  "refunds",
  "law",
  "woods",
  "van",
  "customers",
] as const;

const GIVEN = {
  atTime: null,
  chapter: null,
  givenBy: null,
  isExcused: false,
  isRequired: false,
  isStarted: false,
  kind: "training",
  language: null,
  minutes: null,
  nextLessonId: null,
  picture: null,
  situationId: null,
  trainingId: null,
  waitsFor: "lessons",
  waitsForPerson: null,
  who: null,
  words: null,
} as const satisfies Partial<TodayItem>;

export function ZoonkCourses() {
  const t = useExtracted("teamDemo");
  const currency = useBillCurrency();

  return (
    <TeamChildPage at="courses" back={t("Courses")} person={MAYA} title={t("Zoonk’s courses")}>
      <LibrarySearch
        company={ADDRESS}
        cost={{ currency, kind: "company", lessonCents: TEAM_PRICES[currency].lesson }}
        mayGive
        today={new Date(TODAY)}
      />
    </TeamChildPage>
  );
}

/** Home, for whoever only learns there. */
export function GivenCourses() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const law = useMainLaw();
  const today = new Date(TODAY);
  const ground = { company: FINCH_HOME.color };

  const open = [
    { id: WOODS, title: t("Our woods and fabrics") },
    { id: VAN, title: t("Load a van so nothing moves") },
  ];

  const given = [
    {
      ...GIVEN,
      dueOn: new Date("2027-01-08"),
      id: REFUNDS,
      isStarted: true,
      lessons: { done: 1, total: 4 },
      title: t("Refunds after 30 days"),
    },
    {
      ...GIVEN,
      dueOn: new Date("2027-01-15"),
      id: LAW,
      isRequired: true,
      lessons: { done: 0, total: law.lessons.length },
      title: readWords(law.name, locale),
    },
  ];

  return (
    <TeamPage at="home" hasTitle={false} person={OMAR} title={FINCH_HOME.name}>
      <HomeQueue
        company={ADDRESS}
        entries={given.map((item) => ({ item, kind: "given" as const }))}
        finished={[
          {
            id: CUSTOMERS,
            kind: "training",
            picture: null,
            title: t("How we answer customers"),
            who: null,
          },
        ]}
        ground={ground}
        today={today}
      />
      <TakeOne
        company={ADDRESS}
        ground={ground}
        open={open.map(({ id, title }) => ({
          dueOn: null,
          givenId: id,
          isDone: false,
          isExcused: false,
          isRequired: false,
          lessons: 3,
          minutes: 0,
          picture: null,
          title,
          waitsFor: null,
        }))}
      />
    </TeamPage>
  );
}

const MATERIAL: ComponentProps<typeof GoalEntry>["material"] = {
  asksAccount: false,
  chips: null,
  notices: null,
  onDropFiles: ignore,
  onPaste: () => false,
  onUndo: () => false,
  paperclip: <Paperclip canAttach full={false} onAsk={ignore} onFiles={ignore} />,
};

function OwnStart() {
  return (
    <OnboardingPage backHref="#">
      <OnboardingFrame>
        <GoalEntry
          defaultGoal=""
          error={null}
          goal={useGoalFieldAction({ onSend: ignore })}
          material={MATERIAL}
          signUpHref="#"
        />
      </OnboardingFrame>
    </OnboardingPage>
  );
}

export function OwnCourses() {
  return (
    <DemoLearnProvider>
      <AllowanceProvider allowance={null} coveredBy={FINCH_HOME.name} refresh={ignore}>
        <LearnShell>
          <LearnShellContent>
            <LearnShellMain>
              <OwnStart />
            </LearnShellMain>
          </LearnShellContent>
        </LearnShell>
      </AllowanceProvider>
    </DemoLearnProvider>
  );
}
