"use client";

import { getTestPath } from "@/lib/school-paths";
import { type Today } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ClipboardListIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTestDays } from "../tests/use-test-days";
import { type WaitingLine } from "./use-waiting-lines";

/** Tests an office gave to this person's classes, each until they say how and when their class takes it. */
export function useRoundTestLines({ roundTests, schools }: Pick<Today, "roundTests" | "schools">) {
  const t = useExtracted();
  const locale = useAppLocale();
  const showDays = useTestDays();

  return roundTests.map(
    ({
      assignmentId,
      className,
      firstDay,
      languages,
      lastDay,
      schoolId,
      subjectName,
      title,
      today,
    }): WaitingLine => ({
      action: t({
        description:
          "[button] Opens a test somebody else made, for a teacher to pick paper or screens and a day.",
        message: "Choose how",
      }),
      end: [className, subjectName && readName({ language: locale, languages, name: subjectName })]
        .filter(Boolean)
        .join(" · "),
      href: getTestPath(assignmentId),
      icon: ClipboardListIcon,
      key: assignmentId,
      kind: "roundTest",
      quantity: null,
      school: schools.length > 1 ? (schools.find(({ id }) => id === schoolId) ?? null) : null,
      title,
      until: showDays({ day: lastDay, opensOn: firstDay, today }),
    }),
  );
}
