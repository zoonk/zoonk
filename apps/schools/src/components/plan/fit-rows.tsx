"use client";

import { getPiecePath } from "@/lib/school-paths";
import { type ItemStanding } from "@zoonk/core/schools/library/get-item-standing";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { StudentNames } from "../class/student-names";
import { getKindPicture } from "../look/kind-stickers";
import { PlanSheet } from "./plan-sheet";

/** More names than this are read as a list, not as people. */
const MOST_NAMED = 2;

type Student = ItemStanding["behind"][number];

function toPeople(students: readonly Student[]) {
  return students.map(({ name, personId }) => ({ id: personId, name: name.full }));
}

/** The same class for who needs less in the way, who is done early, and who reads another language at home. */
function FitWords({
  ahead,
  behind,
  gradeKey,
  harder,
  isInTitle,
  itemId,
  language,
  languages,
  subjectId,
}: Omit<Props, "skills"> & {
  /** The sheet is named after those it's hard for. */
  isInTitle: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameLanguage = new Intl.DisplayNames(locale, { type: "language" });

  return (
    <>
      <ListGroup>
        <ListRow>
          <ListRowContent>
            <ListRowTitle>
              {behind.length > 0 && !isInTitle ? (
                <StudentNames students={behind} />
              ) : (
                t("If it’s hard")
              )}
            </ListRowTitle>
            <ListRowDescription className="text-base leading-7" lang={language}>
              {harder}
            </ListRowDescription>
          </ListRowContent>
        </ListRow>
        <ListRow>
          <ListRowContent>
            <ListRowTitle>
              {t({ description: "Students who finish before the others.", message: "Done early" })}
            </ListRowTitle>
            <ListRowDescription className="text-base leading-7" lang={language}>
              {ahead}
            </ListRowDescription>
          </ListRowContent>
        </ListRow>
      </ListGroup>
      {languages.length > 0 && (
        <ListGroup>
          {languages.map((one) => (
            <PictureRow
              key={one.language}
              open={{
                href: getPiecePath({
                  gradeKey,
                  itemId,
                  piece: "sheet",
                  planId: one.planId,
                  subjectId,
                }),
              }}
              picture={getKindPicture("worksheet")}
              title={<StudentNames students={one.students} />}
            >
              {nameLanguage.of(one.language)}
            </PictureRow>
          ))}
        </ListGroup>
      )}
    </>
  );
}

function KnownSkills({ skills }: Pick<ItemStanding, "skills">) {
  const t = useExtracted();

  return (
    <ul className="flex flex-col gap-5">
      {skills.map(({ id, knows, name, tried }) => (
        <li className="flex flex-col gap-2" key={id}>
          <span className="flex justify-between gap-3 text-base">
            <span>{name}</span>
            <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
              {t({
                description:
                  "How many students know something, of how many worked on it, such as 24 of 26.",
                message: "{knows, number} of {tried, number}",
                values: { knows, tried },
              })}
            </span>
          </span>
          <Meter>
            <MeterFill className="bg-success" share={knows / tried} />
          </Meter>
        </li>
      ))}
    </ul>
  );
}

type Props = Pick<ItemStanding, "behind" | "skills"> & {
  ahead: string;
  gradeKey: string;
  /** What's different for those it's hard for. */
  harder: string;
  itemId: string;
  /** The plan's. */
  language: string;
  languages: { language: string; planId: string; students: Student[] }[];
  subjectId: string;
};

/** Two rows under the steps, each opening what it says. */
export function FitRows({ skills, ...fit }: Props) {
  const t = useExtracted();
  const [open, setOpen] = useState<"fit" | "knows" | null>(null);
  const { behind, languages } = fit;
  const named = [...behind, ...languages.flatMap(({ students }) => students)];
  const students = [...new Map(named.map((one) => [one.personId, one])).values()];
  const locale = useAppLocale();
  const isFew = students.length > 0 && students.length <= MOST_NAMED;

  const title = isFew
    ? t({
        description:
          "[students] Opens what's different in a class for these students. {names} is one or two.",
        message: "For {names}",
        values: {
          names: new Intl.ListFormat(locale).format(students.map(({ name }) => name.short)),
        },
      })
    : t("For some students");

  const knows = t("What they know already");

  return (
    <>
      <PictureRow
        art={
          students.length > 0 ? (
            <FaceStack
              isNamed
              most={2}
              people={toPeople(students)}
              size={students.length === 1 ? "100cqw" : "60cqw"}
            />
          ) : undefined
        }
        open={{ onClick: () => setOpen("fit") }}
        picture={getKindPicture("helpers")}
        title={title}
      />
      {skills.length > 0 && (
        <PictureRow
          open={{ onClick: () => setOpen("knows") }}
          picture={getKindPicture("grades")}
          title={knows}
        />
      )}
      {open === "fit" && (
        <PlanSheet onClose={() => setOpen(null)} title={title}>
          <FitWords {...fit} isInTitle={isFew && languages.length === 0} />
        </PlanSheet>
      )}
      {open === "knows" && (
        <PlanSheet kind="grades" onClose={() => setOpen(null)} title={knows}>
          <KnownSkills skills={skills} />
        </PlanSheet>
      )}
    </>
  );
}
