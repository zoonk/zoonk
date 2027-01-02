import { type OutlineLesson } from "@zoonk/core/brands/courses/get-brand-course";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleDashedIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type State = OutlineLesson["state"];

function useStateName({ problem, status }: State): string {
  const t = useExtracted();

  switch (status) {
    case "live":
      return t({
        description: "Read by screen readers: a lesson of a course that people can open.",
        message: "On your page",
      });
    case "writing":
      return t({
        description: "Read by screen readers: our AI is writing this lesson of a course now.",
        message: "Being written",
      });
    case "unwritten":
      return t("Not written yet");
    case "draft":
      return problem
        ? t({
            description:
              "[draft-status] Read by screen readers: a lesson of a course that still lacks something, such as a picture.",
            id: "draftNotReady",
            message: "Not ready yet",
          })
        : t({
            description:
              "[lesson] Read by screen readers: a lesson of a course that can be published.",
            id: "lessonReady",
            message: "Ready",
          });
    default:
      return status satisfies never;
  }
}

function Drawn({ problem, status }: State) {
  switch (status) {
    case "live":
      return <DoneMark className="size-4" />;
    case "writing":
      return <Spinner aria-hidden="true" />;
    case "unwritten":
      return <CircleDashedIcon className="text-muted-foreground size-4" />;
    case "draft":
      return (
        <span
          className={cn(
            "border-foreground size-2.5 rounded-full border-[1.5px]",
            !problem && "bg-foreground",
          )}
        />
      );
    default:
      return status satisfies never;
  }
}

/** How far a lesson is: nothing, being written, started, ready, or there for people to open. */
export function LessonMark({ state }: { state: State }) {
  const name = useStateName(state);

  return (
    <span className="flex size-4 shrink-0 items-center justify-center">
      <span aria-hidden="true" className="contents">
        <Drawn {...state} />
      </span>
      <span className="sr-only">{name}</span>
    </span>
  );
}
