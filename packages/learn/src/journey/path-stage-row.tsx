"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type PathStageView, getPathStageMark } from "./path-stages";

function usePathStageState() {
  const t = useExtracted();

  return (stage: Pick<PathStageView, "lessonsDone" | "state">): string => {
    if (stage.state === "current") {
      return t(", you are here");
    }

    const mark = getPathStageMark(stage);

    if (mark === "finished") {
      return t(", done");
    }

    return mark === "started" ? t(", in progress") : "";
  };
}

export function usePathStageName() {
  const t = useExtracted();

  return (number: number): string =>
    t({
      description:
        "Names one of the numbered parts of a learning plan, each about ten lessons long.",
      message: "Stage {number, number}",
      values: { number },
    });
}

export function PathStageName({
  stage,
}: {
  stage: Pick<PathStageView, "lessonsDone" | "number" | "state">;
}) {
  const name = usePathStageName()(stage.number);
  const state = usePathStageState()(stage);

  return (
    <span
      className={cn(
        "font-semibold tracking-[-0.01em]",
        stage.state === "done" && "text-muted-foreground",
      )}
    >
      {name}
      {state && <span className="sr-only">{state}</span>}
    </span>
  );
}
