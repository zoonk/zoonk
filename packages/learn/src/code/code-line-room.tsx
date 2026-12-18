import { cn } from "@zoonk/ui/lib/utils";
import { codeIndent, gluedIndent, wrapIndent } from "./code-indent";

/** Below this, a block wraps its lines; from it, they keep their shape and the block scrolls. */
export const KEEPS_SHAPE = "@lg:whitespace-pre";

export const LINE_TEXT = "col-start-2 min-w-0 px-1.5 wrap-anywhere whitespace-pre-wrap";

/**
 * A field's line, unseen, which only takes up the rows it would wrap to. Its words are drawn by CSS,
 * so the page's text and find-in-page hold them once.
 */
export function UnseenFieldLine({ className, text }: { className?: string; text: string }) {
  return (
    <div aria-hidden="true" className={cn(LINE_TEXT, "invisible py-2.5", KEEPS_SHAPE, className)}>
      <div
        className="before:content-[attr(data-text)]"
        data-text={gluedIndent(text)}
        style={wrapIndent(codeIndent(text))}
      />
    </div>
  );
}
