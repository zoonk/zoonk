"use client";

import {
  giveToClassAction,
  giveToGradeAction,
  takeFromClassAction,
  takeFromGradeAction,
} from "@/lib/course-actions";
import { type CourseCover } from "@/lib/course-cover";
import { useChange } from "@/lib/use-change";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import Image from "next/image";

type ClassHas = { classId: string; has: boolean; name: string };

/** One of Zoonk's own courses, which a grade can have beside what it's taught. */
export type CourseView = {
  classes: ClassHas[];
  cover: CourseCover | null;
  id: string;
  lessons: number;
  title: string;
};

const ART_SIZE = 64;

function Art({ cover, title }: Pick<CourseView, "cover" | "title">) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted text-muted-foreground flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl text-xl font-semibold"
    >
      {cover ? (
        <Image
          alt=""
          className="size-full object-cover"
          height={ART_SIZE}
          src={cover.url}
          unoptimized={cover.isOnMain}
          width={ART_SIZE}
        />
      ) : (
        title.charAt(0)
      )}
    </span>
  );
}

/** Gives the course to every class of the grade at once, or for a teacher to one of theirs. */
export function CourseCard({
  canGiveGrade,
  course: { classes, cover, id: courseId, lessons, title },
  grade,
  schoolId,
}: {
  canGiveGrade: boolean;
  course: CourseView;
  grade: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const without = classes.filter(({ has }) => !has);
  const [only] = without;
  const course = { courseId, grade };

  function give(to: ClassHas | null) {
    const classId = to?.classId;

    const takeBack = (giftId: string) =>
      change<object>(() =>
        classId
          ? takeFromClassAction({ classId, giftId })
          : takeFromGradeAction({ giftId, schoolId }),
      );

    change<{ giftId: string }>(
      () =>
        classId
          ? giveToClassAction({ ...course, classId })
          : giveToGradeAction({ ...course, schoolId }),
      {
        onDone: ({ giftId }) =>
          showSuccessToast(t("{course} added", { course: title }), {
            label: t("Undo"),
            onClick: () => takeBack(giftId),
          }),
      },
    );
  }

  const add = t({ description: "Gives a course to a class.", message: "Add" });
  const picksClass = !canGiveGrade && without.length > 1;

  return (
    <li className="ring-border flex items-center gap-4 rounded-2xl p-4 ring-1 ring-inset">
      <Art cover={cover} title={title} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-semibold tracking-[-0.01em] text-balance">{title}</span>
        <span className="text-muted-foreground text-xs">
          {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
        </span>
      </span>
      {without.length === 0 && (
        <span className="mr-3 flex">
          <DoneMark className="size-5" />
          <span className="sr-only">
            {t({
              description: "For screen readers: the classes already have this course.",
              message: "Added",
            })}
          </span>
        </span>
      )}
      {picksClass && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button busy={pending} size="bar" variant="outline" />}>
            {add}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {without.map((one) => (
              <DropdownMenuItem key={one.classId} onClick={() => give(one)}>
                {one.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {only && !picksClass && (
        <Button
          aria-label={t("Add {course}", { course: title })}
          busy={pending}
          onClick={() => give(canGiveGrade ? null : only)}
          size="bar"
          variant="outline"
        >
          {add}
        </Button>
      )}
    </li>
  );
}
