"use client";

import { showComingDay } from "@/lib/school-clock";
import { getGivenPath, getTestPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassWork } from "@zoonk/core/schools/work/get-class-work";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Badge } from "@zoonk/ui/components/badge";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

/** What a class was given, with how many did it. What waits for the teacher is the one thing marked. */
export function ClassWorkList({
  languages,
  subjects,
  today,
  work,
}: Pick<ClassWork, "languages" | "subjects" | "today" | "work">) {
  const t = useExtracted();
  const locale = useAppLocale();

  /** Work is due by a day, and a test is on it. */
  const sayDue = ({ dueOn, kind }: { dueOn: string; kind: string }) => {
    const day = showComingDay({ day: dueOn, locale, today });

    return kind === "test"
      ? day
      : t({
          description: "When work is due. {day} is a weekday or a date.",
          message: "By {day}",
          values: { day },
        });
  };

  if (work.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("Nothing given yet")}</p>;
  }

  return (
    <ListGroup>
      {work.map(({ classSubjectId, done, dueOn, id, kind, of, subjectKey, title, toCheck }) => {
        const subject = subjects.find((one) => one.id === classSubjectId);

        const about = [
          subjects.length > 1 && subject
            ? readName({ language: locale, languages, name: subject.name })
            : null,
          dueOn && dueOn >= today ? sayDue({ dueOn, kind }) : null,
        ].filter(Boolean);

        return (
          <ListRowLink href={kind === "test" ? getTestPath(id) : getGivenPath(id)} key={id}>
            <ListRowLeading>
              <SubjectGlyph subject={getSchoolSubject(subjectKey)} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
              {(about.length > 0 || toCheck > 0) && (
                <ListRowDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {toCheck > 0 && (
                    <Badge className="mt-1" variant="secondary">
                      {t("{count, plural, one {# to check} other {# to check}}", {
                        count: toCheck,
                      })}
                    </Badge>
                  )}
                  {about.join(" · ")}
                </ListRowDescription>
              )}
            </ListRowContent>
            <ListRowTrailing>
              <span className="sr-only">
                {t("{done, number} of {all, number} did it", { all: of, done })}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                {`${done}/${of}`}
              </span>
              <Meter as="span" className="w-14 sm:w-32">
                <MeterFill as="span" className="bg-success" share={of > 0 ? done / of : 0} />
              </Meter>
            </ListRowTrailing>
          </ListRowLink>
        );
      })}
    </ListGroup>
  );
}
