import { useSettingsPages } from "@/components/settings/use-settings-pages";
import { canAsk, canKeepClasses, canOpenSettings, canSeeContract } from "@/lib/can-open";
import { getSetupPath } from "@/lib/setup-paths";
import { type MySchool, type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  CalendarDaysIcon,
  ChartColumnIcon,
  CircleHelpIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  ClockIcon,
  EarIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FolderIcon,
  GraduationCapIcon,
  LibraryIcon,
  MailPlusIcon,
  MessageCircleIcon,
  PlusIcon,
  SettingsIcon,
  UserPlusIcon,
  UserXIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type SchoolMenu, useSchoolPlaces } from "../app/school-navigation";
import { type OtherPage, type PageTask } from "./page-task";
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
      label: t({ description: "A teacher's classes of one week.", message: "Week" }),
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
      label: t("Plans"),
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
      label: t({ description: "What a teacher planned or made.", message: "Yours" }),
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
      label: t({ description: "Courses teachers take for themselves.", message: "For you" }),
      words: t({
        description:
          "[search-words] What teachers type to find courses they take for themselves, with a certificate that says their hours. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "teacher training, professional development, certificate, hours, my courses",
      }),
    },
  ];

  return areas.teaching === "change" ? pages.filter((page) => page !== false) : [];
}

/** The same for whoever runs the school. */
function useOfficePages({
  areas,
  hasMessages,
  schoolId,
}: {
  areas: SchoolAreas;
  hasMessages: boolean;
  schoolId: string;
}): OtherPage[] {
  const t = useExtracted();

  const pages: (OtherPage | false)[] = [
    areas.attendance === "change" &&
      areas.people === "change" && {
        href: "/absences",
        icon: UserXIcon,
        id: "absences",
        label: t({ description: "Children who are away without a reason.", message: "Away" }),
        words: t({
          description:
            "[search-words] What people in a school's office type to find the students who aren't at school today. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
          message: "absent today, absences, missing students, who is absent",
        }),
      },
    hasMessages &&
      areas.messages === "change" && {
        href: "/messages/meetings",
        icon: ClockIcon,
        id: "meetings",
        label: t("Meetings"),
        words: t({
          description:
            "[search-words] What teachers type to offer families times to meet. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
          message: "meetings, parent teacher conference, appointment, meet parents, open house",
        }),
      },
    hasMessages &&
      areas.messages === "change" &&
      areas.people === "change" && {
        href: `/messages/new?school=${schoolId}`,
        icon: MessageCircleIcon,
        id: "whole-school",
        label: t({
          description: "Writes one message to every family of a school.",
          message: "Write to every family",
        }),
        words: t({
          description:
            "[search-words] What people in a school's office type to write to all its families at once. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
          message: "all families, whole school, everyone, announcement, notice, no school tomorrow",
        }),
      },
    (areas.people === "change" || areas.contacts === "change" || areas.roles === "change") && {
      href: "/people/add",
      icon: UserPlusIcon,
      id: "add-people",
      label: t({
        description: "Opens the choice of whom to add to a school: a student, an adult or staff.",
        message: "Add somebody",
      }),
      words: t({
        description:
          "[search-words] What people in a school's office type to add one student, a parent or a colleague. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "new student, add student, enroll, add parent, add guardian, new employee",
      }),
    },
    areas.people === "change" &&
      canKeepClasses(areas) && {
        href: "/classes/duolingo",
        icon: FileSpreadsheetIcon,
        id: "bring-language-classes",
        label: t("Classes from Duolingo"),
        words: t({
          description:
            "[search-words] What teachers type to move their language classes from Duolingo for Schools. Not shown. Separate terms with commas.",
          message: "Duolingo, import classes, language classes, class report",
        }),
      },
    areas.people === "change" && {
      href: getSetupPath(schoolId, "people"),
      icon: FileSpreadsheetIcon,
      id: "bring-people",
      label: t("Bring your students"),
      words: t({
        description:
          "[search-words] What people in a school's office type to bring a whole list of students from a file. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "import, spreadsheet, list students, upload list, Excel, CSV, many students",
      }),
    },
    (areas.roles === "change" || areas.contacts === "change") && {
      href: "/people/invite",
      icon: MailPlusIcon,
      id: "invite",
      label: t("Invite people"),
      words: t({
        description:
          "[search-words] What people at a school type to let a teacher or a family in. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message:
          "invite, invitation, new teacher, add teacher, new staff, family access, parent can’t log in, teacher can’t log in, can’t sign in",
      }),
    },
    areas.care !== undefined && {
      href: `/people/talks?school=${schoolId}`,
      icon: EarIcon,
      id: "talks",
      label: t({
        description: "Students the school's team talks about in its weekly meeting.",
        message: "To talk about this week",
      }),
      words: t({
        description:
          "[search-words] What a school's team types to find the students it talks about in its weekly meeting. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "weekly meeting, worried, at risk, struggling students, follow up, dropout",
      }),
    },
    canKeepClasses(areas) && {
      href: "/classes/new",
      icon: PlusIcon,
      id: "new-class",
      label: t("New class"),
      words: t({
        description:
          "[search-words] What people in a school's office type to make a class. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "new class, add class, create class, open class",
      }),
    },
    canSeeContract(areas) && {
      href: "/settings/contract",
      icon: FileTextIcon,
      id: "contract",
      label: t("Plan and billing"),
      words: t({
        description:
          "[search-words] What people at a school type to find its plan with us and what it pays. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "billing, invoice, pay, price, contract, subscription, cancel, trial, credit card",
      }),
    },
  ];

  return pages.filter((page) => page !== false);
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
