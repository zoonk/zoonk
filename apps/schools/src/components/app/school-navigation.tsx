"use client";

import { canSearch } from "@/lib/can-open";
import { pickByChild } from "@/lib/pick-by-child";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { PlaceSideNavigation, PlaceTabBar } from "@zoonk/learn/shell/place-navigation";
import { type FramePlace } from "@zoonk/learn/shell/places";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import {
  BookOpenIcon,
  ChartColumnIcon,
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
  /** A teacher alone, whose classes hold everyone and everything there is. */
  isAlone?: boolean;
  isStudent?: boolean;
  /** A child who doesn't read yet, whose Today is all there is. */
  isYoung?: boolean;
  /** What a student's own marks are called here, where they have no lessons and so no subjects to find them in. */
  myMarks?: string;
  /** A town's office, whose Today is its schools. Classes are each school's. */
  isTown?: boolean;
};

const NOWHERE: SchoolAreas = {};

/**
 * A phone fits five. Search is one of them, and finds a person or a topic sooner than their pages, so those are the
 * ones that go behind More. Without messages there's room for one: what a teacher alone takes to class, or what a
 * town's office comes for.
 */
function pickTabs({
  areas,
  hasLibrary,
  hasMessages,
  hasResults,
}: {
  areas: SchoolAreas;
  hasLibrary: boolean;
  hasMessages: boolean;
  hasResults: boolean;
}) {
  const isLong = hasResults || (areas.people === "change" && areas.teaching === "change");

  return {
    library: !isLong || !hasMessages,
    people: !isLong,
    results: !hasMessages && !hasLibrary,
  };
}

/** Everyone has Today. The rest is what this person may open at the school the menu shows. */
export function useSchoolPlaces({
  areas = NOWHERE,
  hasLessons = false,
  hasMessages = false,
  hasResults = false,
  isAlone = false,
  isStudent = false,
  isYoung = false,
  myMarks,
  isTown = false,
}: SchoolMenu): FramePlace[] {
  const t = useExtracted();

  const hasLibrary = hasLessons && areas.teaching === "change";
  const { library, people, results } = pickTabs({ areas, hasLibrary, hasMessages, hasResults });

  const places: (FramePlace | undefined)[] = [
    { covers: ["/schools"], href: "/today", icon: SunIcon, label: t("Today"), tab: true },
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
    areas.classes && !isTown
      ? {
          href: "/classes",
          icon: PresentationIcon,
          label: t({ description: "The groups of students a school teaches.", message: "Classes" }),
          tab: true,
        }
      : undefined,
    hasLibrary
      ? {
          href: "/library",
          icon: BookOpenIcon,
          label: t({ description: "A school's official topics.", message: "Library" }),
          tab: library,
        }
      : undefined,
    hasMessages
      ? { href: "/messages", icon: MessageCircleIcon, label: t("Messages"), tab: true }
      : undefined,
    // A teacher finds their own students in their classes.
    areas.people === "change" && !isAlone
      ? {
          href: "/people",
          icon: UsersIcon,
          label: t({
            description: "[school] A school's students, families and staff.",
            id: "schoolPeople",
            message: "People",
          }),
          tab: people,
        }
      : undefined,
    hasResults && !isAlone
      ? {
          href: "/results",
          icon: ChartColumnIcon,
          label: t({ description: "How the whole school is doing.", message: "Results" }),
          tab: results,
        }
      : undefined,
  ];

  return isYoung ? [] : places.filter((place) => place !== undefined);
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
      places={useSchoolPlaces(menu)}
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
  const places = useSchoolPlaces(menu);

  if (places.length === 0) {
    return null;
  }

  return (
    <PlaceTabBar
      label={label}
      onSearch={canSearch(menu) ? openCommandPalette : undefined}
      pathname={pathname}
      places={places}
    />
  );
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
