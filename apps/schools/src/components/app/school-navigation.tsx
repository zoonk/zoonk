"use client";

import { canUseLibrary, runsSchool } from "@/lib/can-open";
import { pickByChild } from "@/lib/pick-by-child";
import { type MySchool, type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { PlaceSideNavigation, PlaceTabBar } from "@zoonk/learn/shell/place-navigation";
import { type FramePlace } from "@zoonk/learn/shell/places";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import {
  BookOpenIcon,
  ChartColumnIcon,
  LibraryIcon,
  MessageCircleIcon,
  PresentationIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

export type SchoolMenu = {
  areas?: SchoolAreas;
  /** The school has our lessons, and the library they're in. */
  hasLessons?: boolean;
  /** A family has them everywhere, and the staff where the school keeps families. */
  hasMessages?: boolean;
  hasResults?: boolean;
  /** Our team offers teachers a course in this language. */
  hasTraining?: boolean;
  isStudent?: boolean;
  /** A child who doesn't read yet, whose Today is all there is. */
  isYoung?: boolean;
  /** What a school is decides its menu: a teacher alone has no staff, and a town has schools. */
  kind?: MySchool["kind"];
  /** What a student's own marks are called here, where they have no lessons and so no subjects to find them in. */
  myMarks?: string;
  /** A teacher's only class, which "Classes" opens. */
  onlyClassId?: string;
};

const NOWHERE: SchoolAreas = {};

/** Opened from a class, each at its own address. */
const CLASS_PAGES = ["/classes", "/given", "/plans", "/tests"];

function useStudentPlaces({
  hasLessons,
  isStudent,
  myMarks,
}: Pick<SchoolMenu, "hasLessons" | "isStudent" | "myMarks">): (FramePlace | undefined)[] {
  const t = useExtracted();

  return [
    myMarks ? { href: "/my-marks", icon: ChartColumnIcon, label: myMarks, tab: true } : undefined,
    isStudent && hasLessons
      ? {
          covers: ["/my-marks"],
          href: "/subjects",
          icon: BookOpenIcon,
          label: t("Subjects"),
          tab: true,
        }
      : undefined,
  ];
}

/** Everybody in the school for who runs it, and for a teacher the classes they teach. */
function useClassesPlace({
  areas = NOWHERE,
  isLeader,
  kind,
  onlyClassId,
}: Pick<SchoolMenu, "areas" | "kind" | "onlyClassId"> & { isLeader: boolean }):
  | FramePlace
  | undefined {
  const t = useExtracted();

  if (isLeader) {
    return {
      covers: CLASS_PAGES,
      href: "/people",
      icon: UsersIcon,
      label: t({
        description: "Everybody in the school: its classes, students, families and staff.",
        message: "School",
      }),
      tab: true,
    };
  }

  if (!areas.classes || kind === "network") {
    return undefined;
  }

  return {
    // A teacher opens a student from their class.
    covers: [...CLASS_PAGES, "/people"],
    href: onlyClassId ? `/classes/${onlyClassId}` : "/classes",
    icon: PresentationIcon,
    label: t({ description: "The groups of students a school teaches.", message: "Classes" }),
    tab: true,
  };
}

/**
 * Four at most, the same on a computer and a phone. What isn't a tab is under the face on a phone. A child who doesn't
 * read yet has their Today alone.
 */
export function useSchoolPlaces({
  areas = NOWHERE,
  hasLessons = false,
  hasMessages = false,
  hasResults = false,
  isStudent = false,
  isYoung,
  kind = "school",
  myMarks,
  onlyClassId,
}: SchoolMenu): FramePlace[] {
  const t = useExtracted();
  const isLeader = runsSchool(areas, { kind });
  const studentPlaces = useStudentPlaces({ hasLessons, isStudent, myMarks });
  const classesPlace = useClassesPlace({ areas, isLeader, kind, onlyClassId });

  if (isYoung) {
    return [];
  }

  const library = canUseLibrary(areas, { hasLessons })
    ? {
        href: "/library",
        icon: LibraryIcon,
        label: t({ description: "A school's official topics.", message: "Library" }),
        tab: !isLeader,
      }
    : undefined;

  const places: (FramePlace | undefined)[] = [
    { covers: ["/schools"], href: "/today", icon: SunIcon, label: t("Today"), tab: true },
    ...studentPlaces,
    classesPlace,
    isLeader ? undefined : library,
    hasMessages
      ? { href: "/messages", icon: MessageCircleIcon, label: t("Messages"), tab: true }
      : undefined,
    hasResults && kind !== "solo"
      ? {
          href: "/results",
          icon: ChartColumnIcon,
          label: t({ description: "How the whole school is doing.", message: "Results" }),
          tab: true,
        }
      : undefined,
    isLeader ? library : undefined,
  ];

  return places.filter((place) => place !== undefined);
}

/** With one place, such as the bill for whoever only pays it, there's no menu. */
function useMenuPlaces(menu: SchoolMenu): FramePlace[] {
  const places = useSchoolPlaces(menu);

  return places.length > 1 ? places : [];
}

function useNavigationLabel() {
  const t = useExtracted();

  return t({
    description: "Names the app's main navigation for screen readers.",
    message: "Main menu",
  });
}

/** On the pages of a child who studies at another school, what this person may open there. */
type MenuProps = SchoolMenu & { byChild?: Partial<Record<string, SchoolMenu>> };

const NO_CHILD: Partial<Record<string, SchoolMenu>> = {};

function SidePlaces({ menu, pathname }: { menu: SchoolMenu; pathname: string | null }) {
  return (
    <PlaceSideNavigation
      label={useNavigationLabel()}
      pathname={pathname}
      places={useMenuPlaces(menu)}
    />
  );
}

export function SchoolSideNavigation({ byChild = NO_CHILD, ...menu }: MenuProps) {
  return (
    <WithPathname>
      {(pathname) => (
        <SidePlaces menu={pickByChild(pathname, byChild) ?? menu} pathname={pathname} />
      )}
    </WithPathname>
  );
}

function TabPlaces({ menu, pathname }: { menu: SchoolMenu; pathname: string | null }) {
  const label = useNavigationLabel();
  const places = useMenuPlaces(menu).filter(({ tab }) => tab);

  return places.length > 0 && <PlaceTabBar label={label} pathname={pathname} places={places} />;
}

export function SchoolTabBar({ byChild = NO_CHILD, ...menu }: MenuProps) {
  return (
    <WithPathname>
      {(pathname) => (
        <TabPlaces menu={pickByChild(pathname, byChild) ?? menu} pathname={pathname} />
      )}
    </WithPathname>
  );
}
