import { getClassKeysPath, getClassReportPath } from "@/lib/class-paths";
import { getNewMessagePath } from "@/lib/family-paths";
import {
  getAskPath,
  getAttendancePath,
  getAwayPath,
  getClassPath,
  getClassPlanPath,
  getClassWorkPath,
  getDiaryPath,
  getGivePath,
  getGradesPath,
  getPapersPath,
  getReportsPath,
  getRollPath,
} from "@/lib/school-paths";
import { type SearchClass } from "@zoonk/core/schools/ask/open-search";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import {
  CalendarDaysIcon,
  CalendarOffIcon,
  ChartColumnIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  HandIcon,
  KeyRoundIcon,
  type LucideIcon,
  MessageCircleIcon,
  NotebookPenIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  SettingsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useClassWords } from "./use-class-words";
import { type Known } from "./use-search-start";

/** What a sentence can fill in besides the class. */
export type Filled = {
  /** A day nobody is counted ahead of. */
  day?: string;
  personId?: string;
  subjectId?: string;
};

export type ClassTask = {
  /** Whether this person may, in this class. */
  canIn: (one: SearchClass) => boolean;
  fills?: readonly (keyof Filled)[];
  icon: LucideIcon;
  id: string;
  label: string;
  /** What it's called about one student. */
  labelForOne?: string;
  toPath: (one: SearchClass, filled: Filled) => `/${string}`;
  words: string;
};

const seesMarks = ({ areas, subjects }: SearchClass) => Boolean(areas.marks) && subjects.length > 0;

/** What a class is asked and given: anything, or without our lessons its teacher's own tests. */
function useWorkNames(hasLessons: boolean): { ask: string; give: string; work: string } {
  const t = useExtracted();

  const ask = t({
    description: "On a button. A teacher asks questions to a whole class at once.",
    message: "Ask the class",
  });

  return hasLessons
    ? {
        ask,
        give: t({
          description: "[button] A teacher gives a class something to do.",
          message: "Give work",
        }),
        work: t({
          description: "[class-work] What a class was given to do.",
          id: "classWork",
          message: "Work",
        }),
      }
    : { ask, give: t("New test"), work: t("Tests") };
}

/** What a class's grades are seen, written and printed on, by what the school's place calls each. */
function useMarksTasks({
  said,
  words,
}: {
  said: ReturnType<typeof useClassWords>;
  words: Words | null;
}): (ClassTask | null)[] {
  const t = useExtracted();

  return [
    words && {
      canIn: seesMarks,
      fills: ["subjectId"],
      icon: ClipboardListIcon,
      id: "grades",
      label: words.marks,
      toPath: ({ id }, { subjectId }) => getGradesPath({ classId: id, subjectId }),
      words: said.grades,
    },
    words && {
      canIn: (one) => seesMarks(one) && one.hasAll,
      fills: ["personId"],
      icon: PrinterIcon,
      id: "papers",
      label: words.reportCard,
      toPath: ({ id }, { personId }) => getPapersPath(id, personId),
      words: said.papers,
    },
    words && {
      canIn: (one) => seesMarks(one) && one.areas.attendance !== undefined,
      fills: ["subjectId"],
      icon: PrinterIcon,
      id: "diary",
      label: words.diary,
      toPath: ({ id }, { subjectId }) => getDiaryPath({ classId: id, subjectId }),
      words: said.diary,
    },
    {
      canIn: (one) => seesMarks(one) && one.areas.marks === "change",
      fills: ["subjectId"],
      icon: PencilIcon,
      id: "comments",
      label: t({ description: "What a teacher writes in each report.", message: "Comments" }),
      toPath: ({ id }, { subjectId }) => getReportsPath({ classId: id, subjectId }),
      words: said.comments,
    },
  ];
}

/**
 * What's done in one class, by the words people use for it. Each opens its own page with what the sentence
 * said filled in: nothing here changes, sends or prints by itself.
 */
export function useClassTasks({
  hasLessons,
  keepsRecords,
  staff,
}: {
  hasLessons: boolean;
  /** Whether it has families to write to and hear from. */
  keepsRecords: boolean;
  staff: Known["staff"];
}): ClassTask[] {
  const t = useExtracted();
  const words = staff?.words ?? null;
  const said = useClassWords(words);
  const named = useWorkNames(hasLessons);
  const marks = useMarksTasks({ said, words });

  const tasks: (ClassTask | false | null)[] = [
    {
      canIn: ({ areas }) => areas.attendance !== undefined,
      fills: ["day"],
      icon: ClipboardCheckIcon,
      id: "attendance",
      label: t("Attendance"),
      toPath: ({ id }, { day }) =>
        day ? getRollPath({ classId: id, day }) : getAttendancePath(id),
      words: said.attendance,
    },
    keepsRecords &&
      staff?.tellsAbsences === true && {
        canIn: ({ areas }) => areas.attendance === "change",
        fills: ["personId"],
        icon: CalendarOffIcon,
        id: "away",
        label: t({
          description: "[button] Says ahead that a child won't come to school, or comes later.",
          message: "Away or late",
        }),
        // Nobody named: their page is a tap from their class.
        toPath: ({ id }, { personId }) => (personId ? getAwayPath(personId) : getClassPath(id)),
        words: said.away,
      },
    ...marks,
    {
      canIn: ({ areas }) => areas.teaching === "change",
      icon: CalendarDaysIcon,
      id: "plan",
      label: t({ description: "What a class is going to be taught.", message: "Planning" }),
      toPath: ({ id }) => getClassPlanPath(id),
      words: said.plan,
    },
    {
      canIn: ({ areas, subjects }) => areas.work === "change" && subjects.length > 0,
      fills: ["subjectId"],
      icon: PlusIcon,
      id: "give",
      label: named.give,
      toPath: ({ id }, { subjectId }) => getGivePath({ classId: id, subjectId }),
      words: said.give,
    },
    {
      canIn: ({ areas }) => areas.work !== undefined,
      icon: ClipboardListIcon,
      id: "work",
      label: named.work,
      toPath: ({ id }) => getClassWorkPath(id),
      words: said.work,
    },
    {
      canIn: ({ areas }) => areas.work !== undefined,
      fills: ["subjectId"],
      icon: ChartColumnIcon,
      id: "report",
      label: t({
        description: "[noun] One page about what a class did in a term and what it knows.",
        message: "Report",
      }),
      toPath: ({ id }, { subjectId }) => getClassReportPath(id, { subjectId }),
      words: said.report,
    },
    hasLessons && {
      canIn: ({ areas }) => areas.teaching === "change",
      fills: ["subjectId"],
      icon: HandIcon,
      id: "ask",
      label: named.ask,
      toPath: ({ id }, { subjectId }) => getAskPath({ classId: id, subjectId }),
      words: said.ask,
    },
    {
      canIn: ({ areas }) => areas.keys !== undefined,
      icon: KeyRoundIcon,
      id: "keys",
      label: t("How students log in"),
      toPath: ({ id }) => getClassKeysPath(id),
      words: said.keys,
    },
    keepsRecords && {
      canIn: ({ areas }) => areas.messages === "change",
      fills: ["personId"],
      icon: MessageCircleIcon,
      id: "message",
      label: t("Write to the families"),
      labelForOne: t({
        description: "[button] Writes a message to one student's family.",
        message: "Write to their family",
      }),
      toPath: ({ id }, { personId }) => getNewMessagePath({ classId: id, personId }),
      words: said.message,
    },
    {
      canIn: ({ areas }) => areas.notes === "change",
      icon: NotebookPenIcon,
      id: "note",
      label: t({
        description: "Writes something down about a student, for the school to remember.",
        message: "Write a note",
      }),
      toPath: ({ id }) => getClassPath(id),
      words: said.note,
    },
    {
      canIn: ({ areas }) => areas.classes === "change",
      icon: SettingsIcon,
      id: "setup",
      label: t({ description: "Opens what a class is set up with.", message: "Change the class" }),
      toPath: ({ id }) => `/classes/${id}/edit`,
      words: said.setup,
    },
  ];

  return tasks.filter((task): task is ClassTask => Boolean(task));
}
