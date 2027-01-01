"use client";

import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { Toggle } from "@zoonk/ui/components/toggle";
import { type ReactNode } from "react";

type Student = {
  enrollmentId: string;
  name: { full: string; initials: string; short: string };
  personId: string;
};

const FACE = 44;

/** Some of a class: everybody or nobody with one press, and each by their face. */
export function PickStudents({
  children,
  everybody,
  onPick,
  picked,
  students,
}: {
  /** Other picks made ready, beside everybody. */
  children?: ReactNode;
  everybody: string;
  onPick: (picked: string[]) => void;
  picked: readonly string[];
  students: readonly Student[];
}) {
  const isAll = picked.length === students.length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <Toggle
          onPressedChange={() =>
            onPick(isAll ? [] : students.map(({ enrollmentId }) => enrollmentId))
          }
          pressed={isAll}
          size="lg"
          variant="outline"
        >
          {everybody}
        </Toggle>
        {children}
      </div>
      <FaceWall className="mx-0! justify-between" size={FACE}>
        {students.map(({ enrollmentId, name, personId }) => {
          const isPicked = picked.includes(enrollmentId);

          return (
            <FaceWallPerson
              isPicked={isPicked}
              key={enrollmentId}
              label={name.short}
              open={{
                onClick: () =>
                  onPick(
                    isPicked
                      ? picked.filter((id) => id !== enrollmentId)
                      : [...picked, enrollmentId],
                  ),
              }}
              person={{ id: personId, name: name.full }}
            >
              {/* A class picked whole would be a wall of black: each keeps their ground, and the check says it. */}
              <span className="text-[34cqw] leading-none font-medium">{name.initials}</span>
            </FaceWallPerson>
          );
        })}
      </FaceWall>
    </div>
  );
}
