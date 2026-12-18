import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";

/** A sentence the lesson quotes as it stands, with where it comes from and what it decides. */
export function SourcedQuote({
  className,
  limit,
  source,
  text,
}: {
  className?: string;
  limit?: string;
  source?: string;
  text: string;
}) {
  const note = [source, limit].filter(Boolean).join(" · ");

  return (
    <div className={cn("flex flex-col gap-2", className)} data-slot="sourced-quote">
      <blockquote className="border-s-2 ps-3">
        <LessonRichText text={text} />
      </blockquote>
      {note && <p className="text-muted-foreground text-xs">{note}</p>}
    </div>
  );
}
