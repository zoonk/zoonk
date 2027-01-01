import { canOpenSettings, canSearch, runsSchool } from "@/lib/can-open";
import { getChildSchools } from "@/lib/child-schools";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { listTrainingCourses } from "@zoonk/core/courses/training-courses";
import { getAlarms } from "@zoonk/core/schools/absences/get-absences";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { PlaceTabBarSkeleton } from "@zoonk/learn/shell/place-navigation";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Suspense } from "react";
import { AlarmBar } from "../absences/alarm-bar";
import { SchoolSearch } from "../search/school-search";
import { isYoung } from "../student-app/student-ages";
import { SideSearch } from "./find-anything";
import { OwnSchoolOnly } from "./own-school-only";
import { SchoolSideAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";
import { type SchoolMenu, SchoolSideNavigation, SchoolTabBar } from "./school-navigation";
import { SettingsSideLink } from "./settings-link";

async function Settings() {
  const [current, childSchools] = await Promise.all([getCurrentSchool(), getChildSchools()]);

  return (
    current &&
    canOpenSettings(current.areas) && (
      <OwnSchoolOnly childIds={Object.keys(childSchools)}>
        <SettingsSideLink />
      </OwnSchoolOnly>
    )
  );
}

async function readMyMarks(schoolId: string): Promise<string | undefined> {
  const words = await getSchoolWords({ language: await getAppLocale(), schoolId });
  return words?.myMarks;
}

/** A teacher's one class, which their menu opens. */
async function readOnlyClass(current: CurrentSchool | null): Promise<string | undefined> {
  if (
    !current?.areas.classes ||
    current.school.kind === "network" ||
    runsSchool(current.areas, current.school)
  ) {
    return undefined;
  }

  const answer = await getClasses({ schoolId: current.school.id });
  const [only, ...others] = answer.status === "ready" ? answer.data.classes : [];
  return others.length === 0 ? only?.id : undefined;
}

async function getMenu(): Promise<SchoolMenu> {
  const [current, mine] = await Promise.all([getCurrentSchool(), getMySchools()]);
  const isStudent = mine?.kind === "student";
  const me = isStudent ? await getMyName() : null;
  const hasFamily = mine?.schools.some(({ isFamily }) => isFamily) ?? false;

  return {
    areas: current?.areas,
    hasLessons: current?.school.hasLessons,
    hasMessages:
      hasFamily || (current?.school.keepsRecords && current.areas.messages !== undefined),
    hasResults: current?.areas.results !== undefined,
    isStudent,
    isYoung: isYoung(me?.age ?? null),
    kind: current?.school.kind,
    myMarks:
      isStudent && current && !current.school.hasLessons
        ? await readMyMarks(current.school.id)
        : undefined,
    onlyClassId: await readOnlyClass(current),
  };
}

/** What this person may open at each school a child of theirs goes to, for that child's pages. */
async function getChildMenus(): Promise<Record<string, SchoolMenu>> {
  const childSchools = await getChildSchools();

  return Object.fromEntries(
    await Promise.all(
      Object.entries(childSchools).map(async ([childId, { hasLessons, id, kind }]) => {
        const areas = await getMyAreas({ schoolId: id });

        const menu: SchoolMenu = {
          areas,
          hasLessons,
          hasMessages: true,
          hasResults: areas.results !== undefined,
          kind,
        };

        return [childId, menu] as const;
      }),
    ),
  );
}

async function Navigation({ at }: { at: "side" | "tabs" }) {
  const [menu, byChild] = await Promise.all([getMenu(), getChildMenus()]);

  return at === "side" ? (
    <SchoolSideNavigation {...menu} byChild={byChild} />
  ) : (
    <SchoolTabBar {...menu} byChild={byChild} />
  );
}

async function Search() {
  const [current, menu] = await Promise.all([getCurrentSchool(), getMenu()]);

  if (!current || !canSearch(menu)) {
    return null;
  }

  const { hasLessons, id, keepsRecords, kind, name, timeZone } = current.school;

  const training =
    current.school.hasLessons && current.areas.teaching === "change"
      ? await listTrainingCourses(await getAppLocale())
      : [];

  return (
    <SchoolSearch
      menu={{ ...menu, hasTraining: training.length > 0 }}
      school={{ hasLessons, id, keepsRecords, kind, name, timeZone }}
    />
  );
}

/** Every school this person answers for, whichever one their menu shows: a missing child can't wait for a tab. */
async function Alarms() {
  const mine = await getMySchools();

  if (mine?.kind !== "adult") {
    return null;
  }

  const answers = await Promise.all(
    mine.schools.map(async ({ id }) => ({ answer: await getAlarms({ schoolId: id }), id })),
  );

  return answers.map(({ answer, id }) =>
    answer.status === "ready" ? <AlarmBar first={answer.data} key={id} schoolId={id} /> : null,
  );
}

export function SchoolFrame({ children }: { children: React.ReactNode }) {
  return (
    <PlaceFrame
      account={<SchoolSideAccount />}
      foot={
        <Suspense fallback={null}>
          <Settings />
        </Suspense>
      }
      identity={<SchoolIdentity />}
      navigation={
        <Suspense fallback={<SchoolSideNavigation />}>
          <Navigation at="side" />
        </Suspense>
      }
      search={
        // Its field's own room, so the places under it don't move when it comes.
        <Suspense fallback={<div className="h-9" />}>
          <SideSearch />
        </Suspense>
      }
      tabs={
        <Suspense fallback={<PlaceTabBarSkeleton />}>
          <Navigation at="tabs" />
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <Alarms />
      </Suspense>
      <Suspense fallback={null}>
        <Search />
      </Suspense>
      {children}
    </PlaceFrame>
  );
}
