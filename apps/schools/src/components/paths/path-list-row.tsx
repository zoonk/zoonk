"use client";

import { FaceStack } from "@zoonk/learn/_components/person-face";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useStudentNames } from "../class/student-names";
import { type ShownPath } from "./path-changes";
import { StopChain } from "./stop-chain";

const FACE = 36;
/** As the cover that opens this page names them. */
const MOST_NAMED = 3;

/** Over the whole row, whose words and pictures let a press through to it. */
const OPEN_CLASS =
  "hover:bg-muted/50 active:bg-muted/70 focus-visible:ring-ring/50 absolute -inset-x-3 inset-y-1 -z-10 rounded-xl outline-none focus-visible:ring-[3px]";

/**
 * Students who would do the same things, and what they'd do. A press opens it to change. Whoever is left out keeps their
 * place, faint, with the button that puts them back.
 */
export function PathListRow({
  onOpen,
  onPutBack,
  row: { goal, isLeftOut, stops, students },
}: {
  onOpen: () => void;
  onPutBack: () => void;
  row: ShownPath;
}) {
  const t = useExtracted();
  const nameStudents = useStudentNames();
  const names = nameStudents(students);
  const faint = cn("pointer-events-none", isLeftOut && "opacity-40 grayscale");
  const words = cn("pointer-events-none wrap-anywhere", isLeftOut && "text-muted-foreground");

  return (
    <li className="border-border/60 border-b last:border-b-0">
      <div className="relative isolate flex flex-col gap-3.5 py-5">
        <div className="flex items-center gap-3">
          <FaceStack
            className={faint}
            isNamed
            people={students
              .slice(0, MOST_NAMED)
              .map(({ name, personId }) => ({ id: personId, name: name.full }))}
            size={FACE}
          />
          <p className={cn("min-w-0 flex-1 text-sm", words)}>
            {nameStudents(students, MOST_NAMED)}
          </p>
          {/* One button in both, so the keyboard is still on it after a press. */}
          <button
            aria-label={
              isLeftOut
                ? `${t("Undo")}, ${names}`
                : t({
                    description:
                      "[button] Opens the learning path of some students to change it. {goal} is the skill it's for.",
                    message: "Change {goal} for {names}",
                    values: { goal: goal.name, names },
                  })
            }
            className={isLeftOut ? buttonVariants({ size: "lg", variant: "outline" }) : OPEN_CLASS}
            onClick={isLeftOut ? onPutBack : onOpen}
            type="button"
          >
            {isLeftOut && t("Undo")}
          </button>
          {!isLeftOut && (
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none size-4 shrink-0 rtl:rotate-180"
            />
          )}
        </div>
        <p className={cn("text-base font-medium", words)}>{goal.name}</p>
        <div className={faint}>
          <StopChain stops={stops} />
        </div>
      </div>
    </li>
  );
}
