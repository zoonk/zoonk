"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { MyCourses } from "@/components/given/my-courses";
import { OwnZoonkRow } from "@/components/given/own-zoonk-row";
import {
  SHELF_GRID_CLASS,
  SHELF_NAME_CLASS,
  SHELF_TILE_CLASS,
} from "@/components/library/shelf-tile";
import { CertificatesRow } from "@/components/required/certificates-row";
import { CourseArt, useShelves } from "@/components/shelves";
import { findRequirement } from "@zoonk/core/requirements/requirements";
import { AllowanceProvider } from "@zoonk/learn/_components/allowance-context";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { GoalEntry } from "@zoonk/learn/onboarding/entry/goal-entry";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { OnboardingFrame, OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { LearnShell, LearnShellContent, LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ADDRESS, TODAY, TeamChildPage, TeamPage, toId } from "./team-frame";
import { FINCH_HOME, MAYA, OMAR } from "./team-people";

const ignore = () => null;

/** Our courses, as a company sees them. */
export function ZoonkCourses() {
  const t = useExtracted("teamDemo");

  return (
    <TeamChildPage at="courses" back={t("Courses")} person={MAYA} title={t("Zoonk’s courses")}>
      <span className="border-input text-muted-foreground flex h-14 items-center gap-3 rounded-2xl border px-4 text-base">
        <SearchIcon aria-hidden="true" className="size-5 shrink-0" />
        {t("Any subject…")}
      </span>
      {useShelves().map(({ courses, name }) => (
        <PageSection key={name}>
          <PageSectionTitle>{name}</PageSectionTitle>
          <div className={SHELF_GRID_CLASS}>
            {courses.map((course) => (
              <span className={SHELF_TILE_CLASS} key={course.name}>
                <span className={SHELF_NAME_CLASS}>{course.name}</span>
                <CourseArt art={course.art} />
              </span>
            ))}
          </div>
        </PageSection>
      ))}
    </TeamChildPage>
  );
}

const LAW = findRequirement("us-harassment-new-york");

/** What the company gave one person, and what anyone there can take. */
export function GivenCourses() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();

  const open = [
    { isDone: true, lessons: 5, title: t("How we answer customers") },
    { isDone: false, lessons: 6, title: t("Our woods and fabrics") },
    { isDone: false, lessons: 3, title: t("Load a van so nothing moves") },
  ];

  return (
    <TeamPage at="courses" person={OMAR} title={t("Courses")}>
      <MyCourses
        company={ADDRESS}
        given={[
          {
            dueOn: new Date("2027-01-08"),
            givenId: toId(1),
            isDone: false,
            isRequired: false,
            lessons: 4,
            minutes: 17,
            title: t("Refunds after 30 days"),
          },
          {
            dueOn: new Date("2027-01-15"),
            givenId: toId(2),
            isDone: false,
            isRequired: true,
            lessons: 7,
            minutes: 21,
            title: LAW?.name[locale] ?? LAW?.name.en ?? "",
          },
        ]}
        open={open.map((course, index) => ({
          ...course,
          dueOn: null,
          givenId: toId(index + open.length),
          isRequired: false,
          minutes: 0,
        }))}
        today={new Date(TODAY)}
      />
      <CertificatesRow company={ADDRESS} />
      <OwnZoonkRow />
    </TeamPage>
  );
}

/** What somebody meets on their own Zoonk, which the company pays for and never sees. */
export function OwnCourses() {
  const goal = useGoalFieldAction({ onSend: ignore });

  return (
    <DemoLearnProvider>
      <AllowanceProvider allowance={null} coveredBy={FINCH_HOME.name} refresh={ignore}>
        <LearnShell>
          <LearnShellContent>
            <LearnShellMain>
              <OnboardingPage backHref="#">
                <OnboardingFrame>
                  <GoalEntry
                    defaultGoal=""
                    error={null}
                    goal={goal}
                    hasAccount
                    material={{
                      asksAccount: false,
                      chips: null,
                      notices: null,
                      onDropFiles: ignore,
                      onPaste: () => false,
                      onUndo: () => false,
                      paperclip: (
                        <Paperclip canAttach full={false} onAsk={ignore} onFiles={ignore} />
                      ),
                    }}
                    signUpHref="#"
                  />
                </OnboardingFrame>
              </OnboardingPage>
            </LearnShellMain>
          </LearnShellContent>
        </LearnShell>
      </AllowanceProvider>
    </DemoLearnProvider>
  );
}
