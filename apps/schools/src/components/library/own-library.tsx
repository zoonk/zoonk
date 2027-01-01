import { OWN_TESTS_PATH } from "@/lib/school-paths";
import { type OwnLibraryLesson } from "@zoonk/core/schools/library/own-library-lessons";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { type ClassTest } from "@zoonk/core/schools/tests/class-tests";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { PlannedCards } from "../class-plan/planned-cards";
import { ClassTestRows } from "../tests/class-test-rows";
import { OwnLessons } from "./own-lessons";

const MOST = 4;

function Shelf({
  allHref,
  children,
  count,
  title,
}: {
  /** Where all of them are, once there are more than the shelf shows. */
  allHref?: string;
  children: React.ReactNode;
  count: number;
  title: string;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{title}</PageSectionTitle>
        {allHref && count > MOST && (
          <LearnLink className={buttonVariants({ size: "sm", variant: "ghost" })} href={allHref}>
            {t({
              description:
                "On a button. Shows every topic of a unit. {count} is how many there are.",
              message: "All {count, number}",
              values: { count },
            })}
          </LearnLink>
        )}
      </PageSectionHeader>
      {children}
    </PageSection>
  );
}

/** Whose class each plan is for, by its id. */
export function nameClasses(plans: PlanList["coming"]): Record<string, string> {
  return Object.fromEntries(plans.map(({ plan, track }) => [plan.id, track.className]));
}

const listPlans = ({ coming, past }: Pick<PlanList, "coming" | "past">) => [
  ...coming,
  ...past.filter(({ plan }) => plan.itemIds.length > 0),
];

type Own = {
  lessons: readonly OwnLibraryLesson[];
  plans: Pick<PlanList, "coming" | "past" | "today">;
  tests: readonly ClassTest[];
};

export function isOwnLibraryEmpty({ lessons, plans, tests }: Own): boolean {
  return listPlans(plans).length + tests.length + lessons.length === 0;
}

/** What a teacher planned, tested and had made, a shelf each. */
export function OwnLibrary({ lessons, plans: { coming, past, today }, tests }: Own) {
  const t = useExtracted();
  const plans = listPlans({ coming, past });

  return (
    <>
      {plans.length > 0 && (
        <Shelf allHref="/plans" count={plans.length} title={t("Lesson plans")}>
          <PlannedCards lineOf={nameClasses(plans)} plans={plans.slice(0, MOST)} today={today} />
        </Shelf>
      )}
      {tests.length > 0 && (
        <Shelf allHref={OWN_TESTS_PATH} count={tests.length} title={t("Tests")}>
          <ClassTestRows most={MOST} tests={tests} />
        </Shelf>
      )}
      {lessons.length > 0 && (
        <Shelf count={lessons.length} title={t("Lessons")}>
          <OwnLessons lessons={lessons} />
        </Shelf>
      )}
    </>
  );
}
