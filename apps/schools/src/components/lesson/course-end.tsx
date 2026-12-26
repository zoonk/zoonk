"use client";

import { SchoolLink } from "@/components/app/school-link";
import {
  TASK_WRAPPING_ACTION_CLASS,
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { DrawnCertificate } from "@zoonk/learn/certificates/certificate-drawing";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";

type DonePlace = Pick<ComponentProps<typeof SchoolLink>, "href">;

/** Leaves a finished lesson, beside the button that goes on. */
export function DoneLink({ href }: DonePlace) {
  const t = useExtracted();

  return (
    <SchoolLink
      className={cn(buttonVariants({ size: "xl", variant: "outline" }), TASK_WRAPPING_ACTION_CLASS)}
      href={href}
    >
      <TaskActionLabel>
        {t({
          description: "[button] Leaves a finished lesson for the Today page.",
          message: "Done",
        })}
      </TaskActionLabel>
    </SchoolLink>
  );
}

/** The last lesson of a course: the certificate itself is what it says. */
export function CourseEnd({
  certificate: { completedOn, name, title },
  cheer,
  children,
  href,
}: DonePlace & {
  certificate: { completedOn: string; name: string; title: string };
  /** Who's glad about it, above the words. */
  cheer?: React.ReactNode;
  /** The button that opens the certificate. */
  children: React.ReactNode;
}) {
  const t = useExtracted();

  return (
    <>
      <TaskBody className="gap-8">
        {cheer}
        <MomentHeader title={t("Your certificate is ready")} />
        <DrawnCertificate
          className="rounded-xl"
          facts={{
            audience: null,
            completedOn,
            courseLevel: null,
            kind: "course",
            level: null,
            recipientName: name,
            targetLanguage: null,
            title,
          }}
        />
      </TaskBody>
      <TaskActionBar>
        <TaskActions>
          <DoneLink href={href} />
          {children}
        </TaskActions>
      </TaskActionBar>
    </>
  );
}
