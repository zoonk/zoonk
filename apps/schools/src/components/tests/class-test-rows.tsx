"use client";

import { getTestPath } from "@/lib/school-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassTest } from "@zoonk/core/schools/tests/class-tests";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../look/class-circle";
import { useTestDays } from "./use-test-days";

/** As large in its card as a picture is. */
const CIRCLE = "72cqw";

/** What needs its teacher first, then what's coming, then what's over, each in the order it comes. */
const NEEDS = ["toFinish", "toGrade", "coming", "over"] as const satisfies ClassTest["needs"][];

/** The one thing more a card says: what it needs, or its day. */
function useLine() {
  const t = useExtracted();
  const locale = useAppLocale();
  const showDays = useTestDays();

  return ({ day, needs, opensOn, today }: ClassTest) => {
    if (needs === "toFinish") {
      return t({
        description: "Under a test its teacher is still making.",
        message: "Not given yet",
      });
    }

    if (needs === "toGrade") {
      return t({
        description: "Under a test whose papers or answers wait for its teacher.",
        message: "To check",
      });
    }

    if (!day) {
      return t("Any day");
    }

    return day < today
      ? formatIsoDate({ isoDate: day, locale, today })
      : showDays({ day, opensOn, today });
  };
}

/** The tests of somebody's classes, by whose each one is. */
export function ClassTestRows({
  most,
  tests,
}: {
  /** Left out, all of them. */
  most?: number;
  tests: readonly ClassTest[];
}) {
  const language = useAppLocale();
  const sayLine = useLine();
  const namesSubject = new Set(tests.map(({ subjectKey }) => subjectKey)).size > 1;
  const inOrder = NEEDS.flatMap((needs) => tests.filter((test) => test.needs === needs)).slice(
    0,
    most,
  );

  return (
    <CoverShelf>
      <PictureCards>
        {inOrder.map((test) => {
          const { className, id, needs, school, subjectName, title } = test;

          return (
            <PictureCard
              art={
                <ClassCircle
                  className="**:data-[slot=class-circle-face]:bg-background @max-[32rem]/cover:**:data-[slot=class-circle-face]:bg-muted"
                  crest={school}
                  name={className}
                  size={CIRCLE}
                />
              }
              key={id}
              open={{ href: getTestPath(id) }}
              state={needs === "over" ? "done" : "ready"}
              title={title}
            >
              <span
                className={
                  needs === "toGrade" || needs === "toFinish"
                    ? "text-foreground font-medium"
                    : "first-letter:uppercase"
                }
              >
                {[
                  namesSubject && readName({ language, languages: [], name: subjectName }),
                  sayLine(test),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </PictureCard>
          );
        })}
      </PictureCards>
    </CoverShelf>
  );
}
