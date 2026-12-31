"use client";

import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";

const FACE = 36;

/** What only a person can say about a sheet, over the camera, which rests until it's answered. */
export function ScanQuestion({
  art,
  children,
  footer,
  line,
  place,
  student,
  title,
}: {
  /** Whom it's about, large, over the question. */
  art?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  line?: string;
  /** Which of this sheet's doubts it is. */
  place?: { current: number; of: number };
  /** Whose sheet it is. */
  student?: TestPile["students"][number];
  title: string;
}) {
  const t = useExtracted();
  const ref = useRef<HTMLElement>(null);

  // The camera's page is under it, so a screen reader and the keyboard go on from here.
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);

  return (
    <main
      className="bg-background fixed inset-0 z-20 flex flex-col overflow-y-auto pt-[env(safe-area-inset-top)] outline-none"
      data-slot="scan-question"
      ref={ref}
      tabIndex={-1}
    >
      <div className="flex min-h-16 items-center gap-2.5 px-4 text-base font-semibold sm:px-8">
        {student && (
          <>
            <PersonFace
              isNamed
              person={{ id: student.personId, name: student.name.full }}
              size={FACE}
            />
            {student.name.short}
          </>
        )}
        {place && place.of > 1 && (
          <span className="text-muted-foreground ms-auto text-sm font-normal tabular-nums">
            {t({
              description: "Which one of several is on the screen, such as 1 of 3.",
              message: "{current, number} of {of, number}",
              values: place,
            })}
          </span>
        )}
      </div>
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pt-6 pb-8 sm:px-8 lg:pt-16">
        <div
          className={art ? "flex flex-col items-center gap-3 text-center" : "flex flex-col gap-2"}
        >
          {art}
          <PageTitle>{title}</PageTitle>
          {line && <p className="text-muted-foreground text-base">{line}</p>}
        </div>
        {children}
      </div>
      {footer && (
        <TaskActionBar>
          <TaskActions>{footer}</TaskActions>
        </TaskActionBar>
      )}
    </main>
  );
}
