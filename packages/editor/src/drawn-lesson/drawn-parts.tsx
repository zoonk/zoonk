"use client";

import { type DrawnDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { type DrawnLine as Line } from "@zoonk/core/library/drawings/drawn-lines";
import { LessonIconImage } from "@zoonk/learn/_components/lesson-icon";
import { DrawnLine, type Written } from "./drawn-line";

const ROLE_CLASS: Record<Line["role"], string> = {
  button: "w-fit min-w-24 rounded-xl border px-5 py-2.5 text-center font-semibold",
  label: "text-base leading-snug font-semibold",
  miss: "font-semibold",
  question: "text-lg leading-snug font-semibold text-balance",
  right: "text-success-text font-semibold",
  text: "text-reading",
  title: "text-xl leading-snug font-semibold text-balance",
  why: "text-muted-foreground text-base",
};

export type Editing = { canEdit: boolean; language: string; written: Written };

/** Lines as the screen sets each of them, one under the other. */
export function Lines({ lines, ...editing }: Editing & { lines: readonly Line[] }) {
  return lines.map((line) => (
    <div className={ROLE_CLASS[line.role]} key={line.at}>
      <DrawnLine {...editing} line={line} />
    </div>
  ));
}

/** While it isn't drawn its room stays empty. */
export function DrawnIcon({
  detail,
  name = "",
  size,
}: {
  detail: DrawnDetail;
  name?: string;
  size: number;
}) {
  const icon = detail.drawing.icons[name];

  return (
    <span className="shrink-0" style={{ height: size, width: size }}>
      {icon && <LessonIconImage className="size-full" icon={icon} size={size} />}
    </span>
  );
}
