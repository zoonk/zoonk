import { useSettingsPages } from "@/components/settings/use-settings-pages";
import { canAsk, canKeepClasses, canOpenSettings } from "@/lib/can-open";
import { type MySchool, type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  CalendarDaysIcon,
  ChartColumnIcon,
  CircleHelpIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  FileTextIcon,
  FolderIcon,
  GraduationCapIcon,
  LibraryIcon,
  SettingsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type SchoolMenu, useSchoolPlaces } from "../app/school-navigation";
import { type OtherPage, type PageTask } from "./page-task";
import { useOfficePages } from "./use-office-pages";
import { usePageWords } from "./use-page-words";
import { useTownTasks } from "./use-town-tasks";

/** Pages the sidebar has no room for, which open from another one: a teacher's. */
function useTeachingPages({
  areas,
  hasLessons,
  hasTraining,
}: {
  areas: SchoolAreas;
  /** What the library has is there only with our lessons. */
  hasLessons: boolean;
  hasTraining: boolean;
}): OtherPage[] {
  const t = useExtracted();

  const pages: (OtherPage | false)[] = [
    {
      href: "/week",
      icon: CalendarDaysIcon,
      id: "week",
      label: t({ description: "[timetable] A teacher's classes of one week.", message: "Week" }),
      words: t({
        description:
          "[search-words] What teachers type to find their classes of the week. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "week, my week, schedule, timetable, tomorrow",
      }),
    },
    hasLessons && {
      href: "/plans",
      icon: FileTextIcon,
      id: "plans",
      label: t("Lesson plans"),
      words: t({
        description:
          "[search-words] What teachers type to find all their lesson plans, coming and taught. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "lesson plans, class plans, my plans, approve plans, read plans, taught",
      }),
    },
    hasLessons &&
      areas.work === "change" && {
        href: "/library/tests",
        icon: ClipboardCheckIcon,
        id: "own-tests",
        label: t("Tests"),
        words: t({
          description:
            "[search-words] What teachers type to find the tests they gave before, to give one again. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
          message: "tests, my tests, exams, quizzes, old tests",
        }),
      },
    hasLessons && {
      href: "/library/questions",
      icon: ClipboardListIcon,
      id: "question-bank",
      label: t({
        description: "[question-label] The questions there are for a test.",
        message: "Questions",
      }),
      words: t({
        description:
          "[search-words] What teachers type to find the questions they can put in a test, by grade, subject and official code. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "question bank, questions, test bank, item bank, exam questions",
      }),
    },
    hasLessons && {
      href: "/library/yours",
      icon: FolderIcon,
      id: "own-library",
      label: t({
        description: "[teacher-made] What a teacher planned or made.",
        id: "teacherMade",
        message: "Yours",
      }),
      words: t({
        description:
          "[search-words] What teachers type to find the plans, tests and lessons they made themselves. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "mine, my lessons, my materials, made by me, saved",
      }),
    },
    hasLessons && {
      href: "/library/subjects",
      icon: LibraryIcon,
      id: "other-subjects",
      label: t("Other subjects"),
      words: t({
        description:
          "[search-words] What teachers type to look at the topics of a subject they don't teach. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "subjects, other grades, curriculum, all topics",
      }),
    },
    hasTraining && {
      href: "/library/training",
      icon: GraduationCapIcon,
      id: "training",
      label: t({ description: "Courses teachers take for themselves.", message: "Training" }),
      words: t({
        description:
          "[search-words] What teachers type to find courses they take for themselves, with a certificate that says their hours. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "teacher training, professional development, certificate, hours, my courses",
      }),
    },
  ];

  return areas.teaching === "change" ? pages.filter((page) => page !== false) : [];
}

/** Every page this person may open that isn't about one class or one person. */
export function usePageTasks({
  menu,
  school,
}: {
  menu: SchoolMenu;
  school: Pick<MySchool, "id" | "keepsRecords" | "kind" | "name">;
}): PageTask[] {
  const t = useExtracted();
  const { areas = {}, hasLessons = false, hasMessages = false, hasTraining = false } = menu;
  const words = usePageWords();
  const places = useSchoolPlaces(menu);

  const settings = useSettingsPages({ areas, schoolName: school.name });

  const teaching = useTeachingPages({ areas, hasLessons, hasTraining });
  const office = useOfficePages({ areas, hasMessages, schoolId: school.id });
  const town = useTownTasks(areas);

  const listed = [
    ...places,
    ...(canOpenSettings(areas)
      ? [{ href: "/settings", icon: SettingsIcon, label: t("Settings") }]
      : []),
  ];

  const named = [
    ...(canAsk(areas, school)
      ? [
          {
            href: "/ask",
            icon: ChartColumnIcon,
            isPlace: false,
            label: t({
              description:
                "The field for a question about a school's own numbers, such as attendance.",
              message: "Ask about your school",
            }),
          },
        ]
      : []),
    ...listed.map((place) => ({ ...place, isPlace: true })),
    ...(canKeepClasses(areas)
      ? [
          {
            href: "/settings/year/days",
            icon: CalendarDaysIcon,
            isPlace: false,
            label: t("Days without class"),
          },
        ]
      : []),
    ...settings.map((page) => ({ ...page, isPlace: false })),
    {
      href: "/help",
      icon: CircleHelpIcon,
      isPlace: false,
      label: t({ description: "[support] The help area for contacting Zoonk.", message: "Help" }),
    },
  ].map(({ href, icon, isPlace, label }) => ({
    href,
    icon,
    id: href,
    isPlace,
    label,
    words: words[href] ?? "",
  }));

  return [
    ...named,
    ...[...teaching, ...office, ...town].map((page) => ({ ...page, isPlace: false })),
  ];
}
