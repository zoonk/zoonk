import { useDueWords } from "@/components/given/day";
import { useExtracted } from "next-intl";

/** A day that passed isn't said: it's theirs to do, and never late. */
export function useWritten(
  { dueOn, minutes, title }: { dueOn: Date | null; minutes: number | null; title: string },
  today: Date,
): string {
  const t = useExtracted();
  const toDue = useDueWords(today);

  const ask = t({
    description: "Ends a short message from whoever leads somebody.",
    message: "Is anything in your way?",
  });

  const time =
    minutes &&
    t({
      description: "In a short message from whoever leads somebody, about a course.",
      message: "It’s {minutes} minutes.",
      values: { minutes: String(minutes) },
    });

  const hello =
    dueOn && dueOn > today
      ? t({
          description:
            "Begins a short message from whoever leads somebody. {title} is a course and {day} a weekday or a date.",
          message: "Hi! “{title}” is for {day}.",
          values: { day: toDue(dueOn, "sentence"), title },
        })
      : t({
          description:
            "Begins a short message from whoever leads somebody. {title} is a course they still have.",
          message: "Hi! You still have “{title}”.",
          values: { title },
        });

  return [hello, time, ask].filter(Boolean).join(" ");
}
