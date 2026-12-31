import { cn } from "@zoonk/ui/lib/utils";

export function ProgramOutput({ className, text }: { className?: string; text: string }) {
  return (
    <pre
      className={cn(
        "font-code min-w-0 text-start text-sm leading-6 tracking-normal wrap-anywhere whitespace-pre-wrap tab-4",
        className,
      )}
      dir="ltr"
      translate="no"
    >
      {text}
    </pre>
  );
}

export function isProgramOutputFence(language: string | null): boolean {
  return language === "text" || language === "plaintext" || language === "txt";
}
