import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon, CheckIcon, PuzzleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";

const SIZE = 64;

export type ShownStop = {
  isDone?: boolean;
  kind: "lesson" | "practice";
  picture: LessonIcon | null;
  /** Nothing yet while nobody wrote it. */
  state?: "making" | "missing" | "ready";
  title: string;
};

const ICONS = { lesson: BookOpenIcon, practice: PuzzleIcon } as const;

/** What each activity of a path is, in a word. */
export function useStopKinds(): Record<ShownStop["kind"], string> {
  const t = useExtracted();

  return {
    lesson: t("Lesson"),
    practice: t({
      description: "[class-exercises] A few questions a teacher gives a class.",
      id: "schoolPractice",
      message: "Practice",
    }),
  };
}

/** One activity by what it's about, with the mark of how it's done in its corner. Without color nobody wrote it yet. */
export function StopPicture({
  className,
  stop: { isDone = false, kind, picture, state = "ready" },
}: {
  className?: string;
  stop: ShownStop;
}) {
  const Icon = ICONS[kind];

  return (
    <span aria-hidden="true" className={cn("relative block size-16 shrink-0", className)}>
      <span className="bg-muted/70 grid size-full place-items-center rounded-2xl">
        <LessonPicture
          className="text-muted-foreground size-[68%]"
          drawn={state !== "ready"}
          picture={picture ?? getKindPicture(kind)}
          size={SIZE}
        />
      </span>
      <span className="bg-background ring-border/60 absolute -inset-e-1.5 -bottom-1.5 grid size-7 place-items-center rounded-full ring-1">
        {state === "making" ? (
          <Spinner aria-hidden="true" className="text-muted-foreground size-4" />
        ) : (
          <Icon className="size-4" />
        )}
      </span>
      {isDone && (
        <span className="bg-success text-background absolute -inset-s-1.5 -top-1.5 grid size-5 place-items-center rounded-full">
          <CheckIcon className="size-3" strokeWidth={3} />
        </span>
      )}
    </span>
  );
}
