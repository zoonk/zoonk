"use client";

import {
  giveToClassAction,
  giveToGradeAction,
  takeFromClassAction,
  takeFromGradeAction,
} from "@/lib/course-actions";
import { useChange } from "@/lib/use-change";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { PlanSheet } from "../plan/plan-sheet";

/** One of our own courses, which a class can have beside what it's taught. */
export type CourseView = {
  /** The class it's opened from has it. */
  has: boolean;
  id: string;
  lessons: number;
  picture: LessonIcon | null;
  title: string;
};

/** Gives the course to this class, or for whoever keeps the school's classes to every one of its grade. */
export function CourseCard({
  classId,
  className,
  course: { has, id: courseId, lessons, picture, title },
  grade,
  gradeName,
  mayGiveGrade,
  schoolId,
}: {
  classId: string;
  className: string;
  course: CourseView;
  grade: string;
  gradeName: string;
  mayGiveGrade: boolean;
  schoolId: string;
}) {
  const t = useExtracted();
  const { change } = useChange();
  const [isAsking, setIsAsking] = useState(false);
  const course = { courseId, grade };

  const give = (toGrade: boolean) => {
    setIsAsking(false);

    const takeBack = (giftId: string) =>
      change<object>(() =>
        toGrade
          ? takeFromGradeAction({ giftId, schoolId })
          : takeFromClassAction({ classId, giftId }),
      );

    change<{ giftId: string }>(
      () =>
        toGrade
          ? giveToGradeAction({ ...course, schoolId })
          : giveToClassAction({ ...course, classId }),
      {
        onDone: ({ giftId }) =>
          showSuccessToast(t("{course} added", { course: title }), {
            label: t("Undo"),
            onClick: () => takeBack(giftId),
          }),
      },
    );
  };

  return (
    <>
      <PictureCard
        chevron={false}
        open={has ? undefined : { onClick: () => (mayGiveGrade ? setIsAsking(true) : give(false)) }}
        picture={picture ?? getKindPicture("lesson")}
        state={has ? "done" : "ready"}
        title={title}
      >
        {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
      </PictureCard>
      {isAsking && (
        <PlanSheet
          foot={
            <div className="flex w-full flex-col gap-2">
              <Button onClick={() => give(false)} size="xl" variant="outline">
                {t({
                  description: "On a button. Gives a course to one class. {name} is the class.",
                  message: "Only {name}",
                  values: { name: className },
                })}
              </Button>
              <Button onClick={() => give(true)} size="xl" variant="outline">
                {t({
                  description: "[button] Gives a course to a grade. {name} is the grade: Grade 7.",
                  message: "Every class of {name}",
                  values: { name: gradeName },
                })}
              </Button>
            </div>
          }
          kind="lesson"
          onClose={() => setIsAsking(false)}
          title={title}
        >
          {null}
        </PlanSheet>
      )}
    </>
  );
}
