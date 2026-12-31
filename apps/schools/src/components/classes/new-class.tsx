"use client";

import { TextField } from "@/components/app/text-field";
import { makeClassAction } from "@/lib/class-actions";
import { getClassPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { NOBODY, NamesField, areGradesPicked } from "./names-field";
import { PickChips } from "./pick-chips";

const MAX_NAME = 40;

type Grade = { key: string; name: string; subjects: string[] };

/** A class in one page. A teacher alone also says what they teach and who's in it, and can start. */
export function NewClass({
  grades,
  isAlone,
  schoolId,
  subjects,
  takesNames,
}: {
  grades: Grade[];
  isAlone: boolean;
  schoolId: string;
  subjects: { key: string; name: string }[];
  takesNames: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const formId = useId();
  const { change, pending } = useChange();
  const [name, setName] = useState("");
  const [onlyGrade, ...otherGrades] = grades;
  // A university has one, so there's nothing to pick.
  const hasOneGrade = onlyGrade !== undefined && otherGrades.length === 0;
  const [gradeKeys, setGradeKeys] = useState(hasOneGrade ? [onlyGrade.key] : []);
  const [teaches, setTeaches] = useState<string[]>([]);
  const [students, setStudents] = useState(NOBODY);

  const inGrades = new Set(
    grades.filter(({ key }) => gradeKeys.includes(key)).flatMap((grade) => grade.subjects),
  );

  const offered = subjects.filter(({ key }) => inGrades.has(key));
  const taught = teaches.filter((key) => inGrades.has(key));

  const isReady =
    name.trim() !== "" &&
    gradeKeys.length > 0 &&
    // A university names its own subjects, so there's none to pick from yet.
    (!isAlone || offered.length === 0 || taught.length > 0) &&
    areGradesPicked(students, gradeKeys);

  function save() {
    change(
      () =>
        makeClassAction({
          gradeKeys,
          grades: students.grades,
          name,
          schoolId,
          students: students.names,
          subjectKeys: isAlone && taught.length > 0 ? taught : undefined,
        }),
      {
        onDone: ({ classId }) => {
          showSuccessToast(t("{name} is ready", { name: name.trim() }));
          // A school's class still needs its teachers and hours, which are on its page.
          if (isAlone) {
            router.push("/classes");
          } else {
            router.push(getClassPath(classId));
          }
        },
        why: { nameTaken: t("There’s already a class with that name.") },
      },
    );
  }

  return (
    <>
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (isReady && !pending) {
            save();
          }
        }}
      >
        <fieldset className="max-w-column flex min-w-0 flex-col gap-8" disabled={pending}>
          <TextField
            autoComplete="off"
            label={t({
              description: "[profile-or-buddy-name] What a person, a class or a role is called.",
              message: "Name",
            })}
            maxLength={MAX_NAME}
            onChange={setName}
            placeholder={hasOneGrade ? undefined : "6A"}
            required
            value={name}
          />
          {!hasOneGrade && (
            <PickChips
              label={t("Grade")}
              onChange={setGradeKeys}
              options={grades}
              picked={gradeKeys}
            />
          )}
          {isAlone && offered.length > 0 && (
            <PickChips
              label={t("What do you teach them?")}
              onChange={setTeaches}
              options={offered}
              picked={taught}
            />
          )}
          {takesNames && (
            <NamesField
              classGrades={grades.filter(({ key }) => gradeKeys.includes(key))}
              onChange={setStudents}
              value={students}
            />
          )}
        </fieldset>
      </form>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            className="w-full lg:w-auto"
            disabled={!isReady}
            form={formId}
            size="lg"
            type="submit"
          >
            {t("Make the class")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

const CHIPS = ["w-20", "w-24", "w-18", "w-22", "w-26"];

export function NewClassSkeleton() {
  return (
    <div aria-hidden="true" className="max-w-column flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-12 rounded-sm" />
        <Skeleton className="h-9 w-full rounded-md" />
      </div>
      <div className="flex flex-wrap gap-2">
        {CHIPS.map((width) => (
          <Skeleton className={`${width} h-8 rounded-lg`} key={width} />
        ))}
      </div>
    </div>
  );
}
