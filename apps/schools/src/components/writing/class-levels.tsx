"use client";

import { getCheckPath, getStudentPath } from "@/lib/school-paths";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { type ClassWriting } from "@zoonk/core/schools/writing/see-class-writing";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useStepWords } from "./step-picker";
import { WriterFace, WriterFaces } from "./writer-face";

type Point = ClassWriting["points"][number];

const PALEST = 12;
const DEEPEST = 85;

/** From pale to deep, however many steps there are. */
function getTint(index: number, count: number): string {
  const share = PALEST + ((DEEPEST - PALEST) * index) / Math.max(count - 1, 1);
  return `color-mix(in oklab, var(--success) ${share}%, var(--background))`;
}

function PointStrip({
  given,
  onOpen,
  openLevel,
  point,
}: {
  given: NamedAssignment;
  onOpen: (level: number | null) => void;
  openLevel: number | null;
  point: Point;
}) {
  const t = useExtracted();
  const panelId = useId();
  const words = useStepWords(point).toReversed();
  const { criterion, levels, upIds } = point;
  const open = levels.find(({ level }) => level === openLevel);

  const who = given.students.filter(({ personId }) => open?.personIds.includes(personId));

  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base">{criterion}</h2>
        {upIds.length > 0 && (
          <span className="flex shrink-0 items-center gap-1 font-mono text-sm tabular-nums">
            <ArrowUpIcon aria-hidden="true" className="text-success size-4" />
            <span aria-hidden="true">{upIds.length}</span>
            <span className="sr-only">
              {t({
                description:
                  "Beside one thing a class's text was read for: how many students do it better than in their text before.",
                message: "{count, plural, one {# moved up} other {# moved up}}",
                values: { count: upIds.length },
              })}
            </span>
          </span>
        )}
      </div>
      <div aria-label={criterion} className="flex h-11 gap-0.5" role="group">
        {levels.map(
          ({ level, personIds }, index) =>
            personIds.length > 0 && (
              <button
                aria-controls={panelId}
                aria-expanded={openLevel === level}
                className={cn(
                  "focus-visible:ring-ring/50 aria-expanded:ring-foreground min-w-8 rounded-md outline-none first:rounded-s-xl last:rounded-e-xl focus-visible:ring-[3px] aria-expanded:z-10 aria-expanded:ring-2",
                  "forced-color-adjust-none",
                )}
                key={level}
                onClick={() => onOpen(openLevel === level ? null : level)}
                style={{ background: getTint(index, levels.length), flex: personIds.length }}
                type="button"
              >
                <span className="sr-only">
                  {t({
                    description:
                      "One part of a bar: how many students' texts do this much of what was asked.",
                    message: "{count, plural, one {# student} other {# students}}: {step}",
                    values: { count: personIds.length, step: words[index] ?? "" },
                  })}
                </span>
              </button>
            ),
        )}
      </div>
      <div className={cn("flex flex-col gap-3 pt-1", !open && "hidden")} id={panelId}>
        {open && (
          <>
            <p className="text-muted-foreground max-w-column text-sm leading-5 text-pretty">
              {words[open.level - 1]}
            </p>
            <WriterFaces>
              {who.map(({ name, personId }) => (
                <WriterFace
                  href={
                    given.mayCheck ? getCheckPath(given.id, personId) : getStudentPath(personId)
                  }
                  isUp={upIds.includes(personId)}
                  key={personId}
                  name={name}
                />
              ))}
            </WriterFaces>
          </>
        )}
      </div>
    </li>
  );
}

/** A class's texts point by point, the lowest step first. No average and no order of students: a press says who. */
export function ClassLevels({ given, writing }: { given: NamedAssignment; writing: ClassWriting }) {
  const [open, setOpen] = useState<{ level: number; pointId: string } | null>(null);

  return (
    <ul className="flex flex-col gap-6">
      {writing.points.map((point) => (
        <PointStrip
          given={given}
          key={point.id}
          onOpen={(level) => setOpen(level === null ? null : { level, pointId: point.id })}
          openLevel={open?.pointId === point.id ? open.level : null}
          point={point}
        />
      ))}
    </ul>
  );
}
