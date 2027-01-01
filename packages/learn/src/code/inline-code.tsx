import { withWordBreakPoints } from "./code-breaks";

/** Short code a line could break in two keeps to one, in a box of its own. */
export function isBoxedInlineCode(code: string): boolean {
  return code.length <= 24 && /[\s-]/u.test(code);
}

/**
 * Code inside a sentence. A word of it short enough to fit on a line moves to the next one whole;
 * a longer one splits where a code line would, its pieces ending flush with the column.
 */
export function InlineCode({ children }: { children: React.ReactNode }) {
  const chip = (
    <code
      className="bg-muted text-foreground font-code rounded-sm box-decoration-clone px-0.5 py-0.5 text-[0.85em] leading-tight wrap-anywhere whitespace-pre-wrap"
      translate="no"
    >
      {typeof children === "string" ? withWordBreakPoints(children) : children}
    </code>
  );

  return typeof children === "string" && isBoxedInlineCode(children) ? (
    <span className="inline-block max-w-full">{chip}</span>
  ) : (
    chip
  );
}
