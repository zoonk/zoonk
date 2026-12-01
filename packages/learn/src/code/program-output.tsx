import { cn } from "@zoonk/ui/lib/utils";

export type OutputRange = { from: number; to: number };

export function ProgramOutput({
  className,
  difference,
  text,
}: {
  className?: string;
  difference?: OutputRange | null;
  text: string;
}) {
  return (
    <pre
      className={cn(
        "min-w-0 font-mono text-sm leading-6 tracking-normal wrap-anywhere whitespace-pre-wrap tab-4",
        className,
      )}
      dir="ltr"
      translate="no"
    >
      {difference ? (
        <>
          {text.slice(0, difference.from)}
          <mark className="bg-transparent text-inherit underline decoration-2 underline-offset-4">
            {text.slice(difference.from, difference.to)}
          </mark>
          {text.slice(difference.to)}
        </>
      ) : (
        text
      )}
    </pre>
  );
}

export function isProgramOutputFence(language: string | null): boolean {
  return language === "text" || language === "plaintext" || language === "txt";
}
