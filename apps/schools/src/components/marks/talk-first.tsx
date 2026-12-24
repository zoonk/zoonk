"use client";

import { type PaperStudent } from "@zoonk/core/schools/marks/paper-facts";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Whoever repeats the grade or has more to do hears it from a person, so their names come before the year goes out. */
export function TalkFirst({
  onPick,
  students,
}: {
  /** Shows that student's report card. */
  onPick: (enrollmentId: string) => void;
  students: readonly PaperStudent[];
}) {
  const t = useExtracted();

  return students.length === 0 ? null : (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "Over the names of the students who repeat the grade or have more to do, before the school shares how the year ended.",
          message: "Talk to them first",
        })}
      </PageSectionTitle>
      <ul className="flex flex-wrap gap-2">
        {students.map(({ enrollmentId, name }) => (
          <li key={enrollmentId}>
            <Button onClick={() => onPick(enrollmentId)} size="sm" variant="outline">
              {name}
            </Button>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
