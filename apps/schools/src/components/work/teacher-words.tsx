"use client";

import { PersonFace } from "@zoonk/learn/_components/person-face";
import { cn } from "@zoonk/ui/lib/utils";
import { MailIcon } from "lucide-react";
import { HearWords } from "../safety/hear-words";
import { useOwnStudent } from "../student-app/own-student";
import { isYoung } from "../student-app/student-ages";

const FACE_SIZE = 44;

/** What a teacher wrote back, first on the page it's about. */
export function TeacherWords({
  children,
  from,
  label,
}: {
  children: string;
  /** Who wrote it. Left out for the teacher themselves, who reads their own. */
  from?: { id: string; name: string } | null;
  label: string;
}) {
  const isHeard = isYoung(useOwnStudent()?.age ?? null);

  return (
    <blockquote
      aria-label={label}
      className={cn(
        "max-w-column flex items-start gap-4 rounded-xl p-5",
        from ? "bg-success/15" : "bg-muted/60",
      )}
    >
      {from ? (
        <PersonFace person={from} size={FACE_SIZE} />
      ) : (
        <span className="flex h-lh shrink-0 items-center">
          <MailIcon aria-hidden="true" className="text-muted-foreground size-4" />
        </span>
      )}
      <p className="min-w-0 flex-1 text-base leading-7 wrap-anywhere whitespace-pre-line">
        {children}
      </p>
      {isHeard && <HearWords words={[children]} />}
    </blockquote>
  );
}
