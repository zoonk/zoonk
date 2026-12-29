"use client";

import { type NewRole } from "@zoonk/core/people/profile/inputs";
import { useExtracted } from "next-intl";

/** What the fields of a job and of a school are called. */
export function useRoleWords(kind: NewRole["kind"]) {
  const t = useExtracted();

  return kind === "work"
    ? {
        add: t({
          description: "Over the fields of a job somebody has or had, on their own page.",
          message: "Add your work",
        }),
        current: t({
          description: "A switch in a job's fields: the person still has it.",
          message: "I work here now",
        }),
        edit: t({
          description: "Over the fields of a job, on one's own page.",
          message: "Edit job",
        }),
        line: t({
          description: "The field for a job's one line, on one's own page.",
          message: "What you do there",
        }),
        pastLine: t({
          description: "The field for the one line of a job somebody left, on one's own page.",
          message: "What you did there",
        }),
        place: t({ description: "The field for where a job is.", message: "Company" }),
        title: t({
          description: "[own-job] The field for the title of a job somebody has or had.",
          id: "ownJobTitle",
          message: "Job title",
        }),
      }
    : {
        add: t({
          description: "Over the fields of a school or course, on one's own page.",
          message: "Add a school",
        }),
        current: t({
          description: "A switch in a school's fields: the person still studies there.",
          message: "I study here now",
        }),
        edit: t({
          description: "Over the fields of a school or course, on one's own page.",
          message: "Edit school",
        }),
        line: t({
          description: "The field for one line about what somebody studied.",
          message: "More about it",
        }),
        pastLine: null,
        place: t({ description: "The field for where somebody studied.", message: "School" }),
        title: t({
          description: "The field for a course, a degree or a subject somebody studied.",
          message: "What you studied",
        }),
      };
}
