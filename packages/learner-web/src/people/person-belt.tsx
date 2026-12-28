import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { Belt } from "@zoonk/ui/components/belt";
import { useExtracted } from "next-intl";

export function useBeltName() {
  const t = useExtracted();

  return ({ color, level }: NonNullable<PublicPerson["belt"]>): string =>
    t({
      description:
        "A belt's color and the level reached on it, beside the belt itself: “Blue 8” is the eighth level of the blue belt.",
      message:
        "{color, select, white {White {level}} yellow {Yellow {level}} orange {Orange {level}} green {Green {level}} blue {Blue {level}} purple {Purple {level}} brown {Brown {level}} red {Red {level}} gray {Gray {level}} black {Black {level}} other {{level}}}",
      values: { color, level: String(level) },
    });
}

export function PersonBelt({ belt }: { belt: NonNullable<PublicPerson["belt"]> }) {
  const getName = useBeltName();

  return (
    <span className="flex items-center gap-1.5">
      <Belt className="w-5" color={belt.color} />
      {getName(belt)}
    </span>
  );
}
