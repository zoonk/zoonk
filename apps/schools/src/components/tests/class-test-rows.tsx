"use client";

import { getTestPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassTest } from "@zoonk/core/schools/tests/class-tests";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { useTestDays } from "./use-test-days";

const NEEDS = ["toFinish", "toGrade", "coming", "over"] as const satisfies ClassTest["needs"][];

function useNeedWords(): Record<ClassTest["needs"], string> {
  const t = useExtracted();

  return {
    coming: t({ description: "Over the tests a class still has to take.", message: "To come" }),
    over: t({ description: "Over the tests a class took.", message: "Already taken" }),
    toFinish: t({ description: "Over the tests nobody gave the class yet.", message: "To finish" }),
    toGrade: t({
      description: "Over the tests a teacher still has to grade.",
      message: "To grade",
    }),
  };
}

function TestRow({ namesSubject, test }: { namesSubject: boolean; test: ClassTest }) {
  const t = useExtracted();
  const language = useAppLocale();
  const showDays = useTestDays();

  const { className, day, done, id, needs, of, opensOn, school, subjectKey, subjectName } = test;
  const { title, today } = test;

  const about = [
    className,
    namesSubject && readName({ language, languages: [], name: subjectName }),
  ].filter(Boolean);

  return (
    <li>
      <ListRowLink href={getTestPath(id)}>
        <ListRowLeading>
          <SubjectGlyph subject={getSchoolSubject(subjectKey)} />
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
            <ListRowDescription>{about.join(" · ")}</ListRowDescription>
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            {school && <SchoolCrest className="size-5" isNamed school={school} />}
            {done > 0 && needs !== "toFinish" && (
              <span>{t("{done, number} of {all, number} did it", { all: of, done })}</span>
            )}
            {day && (
              <span className="inline-block first-letter:uppercase">
                {day < today
                  ? formatIsoDate({ isoDate: day, locale: language, today })
                  : showDays({ day, opensOn, today })}
              </span>
            )}
          </ListRowTrailing>
        </ListRowBody>
      </ListRowLink>
    </li>
  );
}

/** Every test of somebody's classes under what it needs from them now. */
export function ClassTestRows({ tests }: { tests: readonly ClassTest[] }) {
  const words = useNeedWords();
  const namesSubject = new Set(tests.map(({ subjectKey }) => subjectKey)).size > 1;

  return (
    <div className="flex flex-col gap-10">
      {NEEDS.map((needs) => {
        const own = tests.filter((test) => test.needs === needs);

        return (
          own.length > 0 && (
            <PageSection key={needs}>
              <PageSectionTitle>{words[needs]}</PageSectionTitle>
              <ListGroup as="ul">
                {own.map((test) => (
                  <TestRow key={test.id} namesSubject={namesSubject} test={test} />
                ))}
              </ListGroup>
            </PageSection>
          )
        );
      })}
    </div>
  );
}
