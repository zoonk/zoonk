import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { useOpenItem } from "./use-open-item";

/** Begins something a student has to do, or goes on with it. */
export function StartItem({
  item,
  ...look
}: Pick<ComponentProps<typeof EnterButton>, "className" | "size"> & { item: DayItem }) {
  const t = useExtracted();
  const { href, isOpening, open } = useOpenItem(item);

  const begin = item.hasWords
    ? t({
        description:
          "[see-work] Opens work that came back from their teacher, with what the teacher wrote.",
        message: "See it",
      })
    : t({ description: "[start-button] Begins a lesson, a practice or a task.", message: "Start" });

  const label = item.isStarted
    ? t({ description: "Goes on with work already begun.", message: "Continue" })
    : begin;

  return href ? (
    <EnterLink href={href} {...look}>
      {label}
    </EnterLink>
  ) : (
    <EnterButton busy={isOpening} onClick={open} {...look}>
      {label}
    </EnterButton>
  );
}

/** Opens what the class did while they were away. */
export function StartCatchUp() {
  const t = useExtracted();

  return (
    <EnterLink href="/catch-up" size="lg">
      {t({
        description: "On a button. Opens what a class did while this student was away.",
        message: "See what they did",
      })}
    </EnterLink>
  );
}
