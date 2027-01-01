import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PaperDesk, TextLine } from "./paper-desk";

/** A doubt posted at night, and the same one asked on the question itself. */
export function AskPicture({
  buddy,
  className,
  turned = true,
}: {
  /** The tutor's face, sized by its place. */
  buddy?: React.ReactNode;
  className?: string;
  turned?: boolean;
}) {
  const t = useExtracted();

  return (
    <PaperDesk
      card={
        turned && (
          <div className="flex flex-col gap-[0.85em] p-[1em]">
            <span className="bg-muted w-fit self-end rounded-[1em] rounded-ee-[0.3em] px-[1em] py-[0.6em] leading-[1.35em] font-medium">
              {t({
                description:
                  "What a learner asks a tutor about the question they just got wrong, as short as it can be.",
                message: "Why isn’t it this one?",
              })}
            </span>
            <span className="flex items-start gap-[0.7em]">
              <span className="w-[2.6em] shrink-0">{buddy}</span>
              <span className="flex flex-1 flex-col gap-[0.6em] pt-[0.6em]">
                <TextLine width={92} />
                <TextLine width={100} />
                <TextLine width={64} />
              </span>
            </span>
            <span className="text-background bg-foreground ms-auto grid size-[2.2em] place-items-center rounded-[0.6em]">
              <ArrowUpIcon className="size-[1.2em]" />
            </span>
          </div>
        )
      }
      className={className}
    >
      <p className="text-[2.9em] leading-none font-bold tracking-tight tabular-nums">
        {t({
          description:
            "A clock late at night, when nobody is around to answer a question. Write the time the way your language does.",
          message: "11:07 pm",
        })}
      </p>
      <p className="bg-(--school-sheet) mt-[0.9em] w-fit rounded-[0.5em] border-[0.12em] border-current px-[0.8em] py-[0.5em] leading-[1.3em]">
        {t({
          description:
            "On a drawing of a question somebody posted in a course's forum, hours ago, with no answer yet.",
          message: "Waiting for a reply…",
        })}
      </p>
    </PaperDesk>
  );
}
