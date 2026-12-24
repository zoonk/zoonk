import { MailIcon } from "lucide-react";

/** What a teacher wrote back, first on the page it's about. */
export function TeacherWords({ children, label }: { children: string; label: string }) {
  return (
    <blockquote aria-label={label} className="bg-muted/60 flex items-start gap-3 rounded-2xl p-4">
      <span className="flex h-lh shrink-0 items-center">
        <MailIcon aria-hidden="true" className="text-muted-foreground size-4" />
      </span>
      <p className="min-w-0 text-base leading-7 wrap-anywhere whitespace-pre-line">{children}</p>
    </blockquote>
  );
}
