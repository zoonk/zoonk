import { NUMERIC_CLASS } from "@/components/public/landing-styles";
import { ProductWindow } from "@/components/public/product-window";
import { StepList, StepMeter } from "@/components/public/step-list";
import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { type ExampleClosing, getExampleSteps } from "./example-lessons";

const LESSONS_AT_ONCE = 3;

const EXAMPLE_ROWS_CLASS =
  "*:data-[slot=list-row]:min-h-13 **:data-[slot=list-row-title]:text-reading **:data-[slot=list-row-title]:leading-5 **:data-[slot=list-row-trailing]:text-compact";

const EXAMPLE_TITLE_CLASS = "text-base leading-snug font-semibold tracking-[-0.015em]";

async function FollowingLessons({ title }: { title: string }) {
  const t = await getExtracted("marketing");

  return (
    <p className="text-muted-foreground text-compact flex min-h-11 items-center gap-3 border-t">
      <StatusMark status="todo" />
      <span className="min-w-0 grow">
        {t({
          description:
            "The last row of an example list of lessons: what comes after them. {title} names a topic.",
          message: "Then: {title}",
          values: { title },
        })}
      </span>
      <span className={cn(NUMERIC_CLASS, "shrink-0")}>
        {t("{count, plural, one {# lesson} other {# lessons}}", { count: LESSONS_AT_ONCE })}
      </span>
    </p>
  );
}

/** An example plan's next lessons, drawn as Today draws them. */
export async function ExampleLessonsCard({
  closing = "practice",
  lessons,
  title,
}: {
  closing?: ExampleClosing;
  lessons: ExampleLessons;
  title: string;
}) {
  const [t, minutesText, { meter, rows }] = await Promise.all([
    getExtracted("marketing"),
    getMinutesFormatter(),
    getExampleSteps({ closing, lessons }),
  ]);

  return (
    <ProductWindow>
      <div className="flex min-w-0 flex-col gap-0.5 px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
        <p className={EXAMPLE_TITLE_CLASS}>{title}</p>
        <p className="text-muted-foreground text-compact">{t("Example")}</p>
      </div>

      <div className="flex flex-col border-t px-5 pt-4 pb-3 sm:px-6 sm:pb-4">
        <p className={EXAMPLE_TITLE_CLASS}>{lessons.title}</p>
        <StepMeter className="mt-3 mb-1" steps={meter} />
        <StepList className={EXAMPLE_ROWS_CLASS} minutesText={minutesText} steps={rows} />
        <FollowingLessons title={lessons.next} />
      </div>
    </ProductWindow>
  );
}
