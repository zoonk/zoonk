import { getGround } from "@zoonk/learn/_components/ground";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** What a class got wrong together, which is what to teach again: the question, and what was said to it. */
export function MissedMost({
  actions,
  children,
  label,
  question,
}: {
  actions?: React.ReactNode;
  /** What each answer got. */
  children?: React.ReactNode;
  /** In place of the usual words over it. */
  label?: string;
  question: React.ReactNode;
}) {
  const t = useExtracted();
  const { className, style } = getGround("attention");

  return (
    <section
      className={cn(
        "-mx-(--page-gutter) grid gap-x-12 gap-y-6 px-(--page-gutter) py-6 sm:mx-0 sm:rounded-xl sm:p-7",
        Boolean(children) && "lg:grid-cols-2",
        className,
      )}
      data-slot="missed-most"
      style={style}
    >
      <div className="flex min-w-0 flex-col gap-2">
        <h2 className="text-muted-foreground text-sm font-medium">
          {label ??
            t({
              description:
                "Over the question to teach a class again: more of them got it wrong than any other.",
              message: "Worth another look",
            })}
        </h2>
        <div className="text-xl leading-snug font-semibold tracking-tight text-pretty wrap-anywhere">
          {question}
        </div>
        {actions && (
          <div className="mt-auto flex flex-wrap items-center gap-4 pt-4 max-lg:hidden">
            {actions}
          </div>
        )}
      </div>
      {children && <div className="flex min-w-0 flex-col justify-center">{children}</div>}
      {actions && <div className="flex flex-wrap items-center gap-4 lg:hidden">{actions}</div>}
    </section>
  );
}
