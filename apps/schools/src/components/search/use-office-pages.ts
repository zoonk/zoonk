import { canKeepClasses, canSeeContract } from "@/lib/can-open";
import { getSetupPath } from "@/lib/setup-paths";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  ClockIcon,
  EarIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  MailPlusIcon,
  MessageCircleIcon,
  PlusIcon,
  UserPlusIcon,
  UserXIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type OtherPage } from "./page-task";

/** Pages the sidebar has no room for, for whoever runs the school. */
export function useOfficePages({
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
    // A teacher who can't bring them reads there who can.
    (areas.teaching === "change" || (areas.people === "change" && canKeepClasses(areas))) && {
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
