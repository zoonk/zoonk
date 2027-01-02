import { getGround } from "@zoonk/learn/_components/ground";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * What only a person can settle, on the one amber ground: who or what it's about, a sentence, a small
 * line, and its answers with the main one last.
 */
export function SettleCard({
  amount,
  asks = false,
  children,
  className,
  line,
  picture,
  title,
}: {
  /** What the last answer spends: "About $0.06". */
  amount?: string;
  /** A question whose answers weigh the same, so they stand under it. */
  asks?: boolean;
  /** Its two or three answers, each a button. Left out where the answer is on the page under it. */
  children?: React.ReactNode;
  className?: string;
  line?: React.ReactNode;
  /** A face or a `DocumentPage`. */
  picture?: React.ReactNode;
  title: React.ReactNode;
}) {
  const ground = getGround("attention");

  return (
    <div className={cn("@container/settle", className)}>
      <section
        className={cn(
          "flex flex-col gap-4 rounded-xl p-4 @2xl/settle:gap-5 @2xl/settle:p-5",
          !asks && "@2xl/settle:flex-row @2xl/settle:items-center",
          ground.className,
        )}
        data-slot="settle-card"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3.5 @2xl/settle:gap-5">
          {picture}
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="long-words text-base font-semibold text-pretty wrap-anywhere @2xl/settle:text-lg @2xl/settle:leading-6">
              {title}
            </h2>
            {line && (
              <p className="text-muted-foreground [&_a]:soft-link text-sm text-pretty">{line}</p>
            )}
          </div>
        </div>
        {children && (
          <div
            className={cn(
              "[&>.bg-transparent]:bg-background flex flex-wrap items-center gap-2",
              // The price stands under the one button it's for, so on a phone each has a line of its own.
              amount && !asks && "@max-2xl/settle:flex-col @max-2xl/settle:items-stretch",
              !asks &&
                "*:data-[slot=button]:min-w-fit *:data-[slot=button]:flex-1 @2xl/settle:shrink-0 @2xl/settle:*:data-[slot=button]:flex-none @2xl/settle:[&>[data-slot=button]:last-of-type]:order-2",
            )}
            data-slot="settle-answers"
          >
            {children}
            {amount && (
              <span
                className={cn(
                  "text-muted-foreground text-sm",
                  !asks &&
                    "w-full text-center text-xs @2xl/settle:order-1 @2xl/settle:ms-3 @2xl/settle:w-auto @2xl/settle:text-sm",
                )}
              >
                {amount}
              </span>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
