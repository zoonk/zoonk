"use client";

import { NumbersFound } from "@/components/ask/numbers-found";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolApp } from "./school-app";
import { toId, useSchoolPlace } from "./school-data";

/** Each grade's part of right answers this term, and the term before. */
const GRADES = [
  { before: 0.79, value: 0.81 },
  { before: 0.77, value: 0.78 },
  { before: 0.77, value: 0.61 },
  { before: 0.73, value: 0.74 },
  { before: 0.7, value: 0.72 },
];

const FELL = 2;
/** Grades 4 to 8, wherever a place starts counting. */
const FIRST_GRADE = "4";

/** A question in the principal's own words, and the school's numbers. */
export function AskAnswer() {
  const t = useExtracted("schoolDemo");
  const { name, place, words } = useSchoolPlace();
  const grades = place.stages.flatMap((stage) => stage.grades);
  const from = grades.findIndex(({ key }) => key === FIRST_GRADE);
  const math = place.subjects.find(({ key }) => key === "math");

  const parts = GRADES.map((part, index) => {
    const grade = grades[from + index];
    return { ...part, key: grade?.key ?? "", name: grade ? name(grade.name) : null };
  });

  return (
    <SchoolApp at="/today" who="principal">
      <PlaceChildPage back={{ href: "#", label: t("Today") }} title={t("Ask about your school")}>
        <div className="flex flex-col gap-10">
          <InputGroup className="h-12">
            <InputGroupAddon>
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              aria-label={t("Ask about your school")}
              className="text-base"
              defaultValue={t({
                description: "A principal typed this question about the school's numbers.",
                message: "which grade fell in math?",
              })}
            />
          </InputGroup>
          <NumbersFound
            answer={{
              change: { before: 0.77, is: "fell", value: 0.61 },
              comparedWith: null,
              is: "answer",
              notBySubject: false,
              parts,
              period: null,
              pointKey: parts[FELL]?.key ?? null,
              query: {
                by: "grade",
                classIds: [],
                gradeKeys: [],
                kind: "grades",
                point: "fell",
                subjectKeys: ["math"],
                termKey: null,
                topic: null,
                when: null,
              },
              scope: [math ? name(math.name) : "", words.thisTerm],
              term: null,
              unit: "share",
            }}
            canExport
            schoolId={toId(1)}
            words={words}
          />
        </div>
      </PlaceChildPage>
    </SchoolApp>
  );
}
