"use client";

import {
  giveToClassAction,
  giveToGradeAction,
  takeFromClassAction,
  takeFromGradeAction,
} from "@/lib/course-actions";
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

/** A course a grade can have. `courseId` is null while nobody has written it. */
export type CourseView = {
  classes: ClassHas[];
  courseId: string | null;
  imageUrl: string | null;
  key: string;
  /** "34 skills" or "10 lessons". */
  size: string;
  /** Its subject in this place, or null for one of Zoonk's own. */
  subject: string | null;
  title: string;
};

const ART_SIZE = 64;

function Art({ imageUrl, title }: Pick<CourseView, "imageUrl" | "title">) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted text-muted-foreground flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl text-xl font-semibold"
    >
      {imageUrl ? (
        <Image
          alt=""
          className="size-full object-cover"
          height={ART_SIZE}
          src={imageUrl}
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
  course: { classes, courseId, imageUrl, size, subject, title },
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
  const course = { courseId, grade, subject };
  const isWritten = courseId !== null;

  function give(to: ClassHas | null) {
    const ids = to ? { classId: to.classId } : null;

    const takeBack = () =>
      change(() =>
        ids
          ? takeFromClassAction({ ...course, ...ids })
          : takeFromGradeAction({ ...course, schoolId }),
      );

    change(
      async () => {
        const { status } = await (ids
          ? giveToClassAction({ ...course, ...ids })
          : giveToGradeAction({ ...course, schoolId }));

        return { data: {}, status };
      },
      {
        onDone: () =>
          showSuccessToast(
            isWritten
              ? t("{course} added", { course: title })
              : t("{course} added. We’re writing its first lessons.", { course: title }),
            { label: t("Undo"), onClick: takeBack },
          ),
      },
    );
  }

  const add = t({ description: "Gives a course to a class.", message: "Add" });
  const picksClass = !canGiveGrade && without.length > 1;

  return (
    <li className="ring-border flex items-center gap-4 rounded-2xl p-4 ring-1 ring-inset">
      <Art imageUrl={imageUrl} title={title} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-semibold tracking-[-0.01em] text-balance">{title}</span>
        <span className="text-muted-foreground font-mono text-xs">{size}</span>
        {!isWritten && without.length > 0 && (
          <span className="text-muted-foreground text-xs">
            {t({
              description: "A course whose lessons nobody has written.",
              message: "Not written yet",
            })}
          </span>
        )}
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
