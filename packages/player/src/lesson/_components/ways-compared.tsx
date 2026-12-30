import { type Compare } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, MinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

function Fact({ children, icon, name }: { children: string; icon: React.ReactNode; name: string }) {
  return (
    <p className="flex gap-2.5 text-base leading-snug">
      <span className="flex h-lh shrink-0 items-center">{icon}</span>
      <span className="sr-only">{name}</span>
      <span className="min-w-0">
        <LessonRichText text={children} />
      </span>
    </p>
  );
}

function Way({ isOurs = false, way }: { isOurs?: boolean; way: Compare["ours"] }) {
  const t = useExtracted();

  return (
    <li className="flex flex-col gap-2 border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <h3 className={cn("text-base", isOurs ? "font-semibold" : "font-medium")}>{way.name}</h3>
      <Fact
        icon={<CheckIcon aria-hidden="true" className="text-success size-4" />}
        name={t({
          description: "Read by screen readers before what one way of doing something does well.",
          message: "Good for:",
        })}
      >
        {way.goodFor}
      </Fact>
      <div className="text-muted-foreground">
        <Fact
          icon={<MinusIcon aria-hidden="true" className="size-4" />}
          name={t({
            description:
              "Read by screen readers before where one way of doing something falls short.",
            message: "Stops at:",
          })}
        >
          {way.stopsAt}
        </Fact>
      </div>
    </li>
  );
}

/** Each way someone does this today with what it's good for and where it stops, and the company's last. */
export function WaysCompared({ compare: { others, ours } }: { compare: Compare }) {
  return (
    <ul className="bg-card w-full rounded-xl border p-4 sm:p-5" data-slot="ways-compared">
      {others.map((way) => (
        <Way key={way.name} way={way} />
      ))}
      <Way isOurs way={ours} />
    </ul>
  );
}
