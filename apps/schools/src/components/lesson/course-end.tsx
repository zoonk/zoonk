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
import { HomeIcon, type LucideIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";

type DonePlace = Pick<ComponentProps<typeof SchoolLink>, "href">;

/** What a button at a lesson's end says: a mark alone to a child who doesn't read yet. */
export function EndLabel({
  children,
  icon: Icon,
  isHeard,
}: {
  children: string;
  icon: LucideIcon;
  isHeard: boolean;
}) {
  return isHeard ? (
    <>
      <Icon aria-hidden="true" className="size-7" strokeWidth={2.5} />
      <span className="sr-only">{children}</span>
    </>
  ) : (
    <TaskActionLabel>{children}</TaskActionLabel>
  );
}

/** Leaves a finished lesson, beside the button that goes on. */
export function DoneLink({ href, isHeard = false }: DonePlace & { isHeard?: boolean }) {
  const t = useExtracted();

  return (
    <SchoolLink
      className={cn(buttonVariants({ size: "xl", variant: "outline" }), TASK_WRAPPING_ACTION_CLASS)}
      href={href}
    >
      <EndLabel icon={HomeIcon} isHeard={isHeard}>
        {t({
          description: "[button] Leaves a finished lesson for the Today page.",
          message: "Done",
        })}
      </EndLabel>
    </SchoolLink>
  );
}

/** The last lesson of a course: the certificate itself is what it says. */
export function CourseEnd({
  certificate: { completedOn, name, title },
  cheer,
  children,
  href,
  isHeard,
}: DonePlace & {
  certificate: { completedOn: string; name: string; title: string };
  /** Who's glad about it, above the words. */
  cheer?: React.ReactNode;
  /** The button that opens the certificate. */
  children: React.ReactNode;
  isHeard?: boolean;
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
          <DoneLink href={href} isHeard={isHeard} />
          {children}
        </TaskActions>
      </TaskActionBar>
    </>
  );
}
