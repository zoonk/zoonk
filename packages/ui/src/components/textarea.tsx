"use client";

import { useCharactersLeft } from "@zoonk/ui/components/characters-left";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn, mergeRefs } from "@zoonk/ui/lib/utils";
import { type ComponentProps, type RefObject, useLayoutEffect, useRef } from "react";

function markEdges(field: HTMLTextAreaElement) {
  const { clientHeight, scrollHeight, scrollTop } = field;
  field.toggleAttribute("data-more-above", scrollTop > 1);
  field.toggleAttribute("data-more-below", scrollHeight - clientHeight - scrollTop > 1);
}

const px = (value: string) => Number(value.replace("px", ""));

const MIRRORED_STYLES = [
  "fontFamily",
  "fontSize",
  "fontStyle",
  "fontWeight",
  "letterSpacing",
  "lineHeight",
  "overflowWrap",
  "paddingBottom",
  "paddingLeft",
  "paddingRight",
  "paddingTop",
  "tabSize",
  "textIndent",
  "wordBreak",
  "wordSpacing",
] as const;

/**
 * Where the caret's line sits in the field's text, measured on an unseen copy wrapped the same way,
 * and the room to leave around it: the field's padding and a line, which the edge's fade covers, or
 * what a field a line or two tall has.
 */
function caretLine(field: HTMLTextAreaElement) {
  const style = getComputedStyle(field);
  const copy = document.createElement("div");
  const caret = document.createElement("span");

  for (const name of MIRRORED_STYLES) {
    copy.style[name] = style[name];
  }

  Object.assign(copy.style, {
    boxSizing: "content-box",
    left: "-9999px",
    position: "absolute",
    top: "0",
    visibility: "hidden",
    whiteSpace: "pre-wrap",
    width: `${field.clientWidth - px(style.paddingLeft) - px(style.paddingRight)}px`,
  });

  const moving =
    field.selectionDirection === "backward" ? field.selectionStart : field.selectionEnd;

  copy.textContent = field.value.slice(0, moving);
  caret.textContent = "\u200B";
  copy.append(caret);
  document.body.append(copy);
  const { offsetHeight, offsetTop } = caret;
  copy.remove();

  const height = px(style.lineHeight) || offsetHeight;
  const top = offsetTop - (height - offsetHeight) / 2;
  const room = Math.min(px(style.paddingTop) + height, (field.clientHeight - height) / 2);
  return { bottom: top + height, room, top };
}

/**
 * Browsers scroll a field only until its caret touches the edge, under the fade, and not at all when
 * the field shrinks under it, as it does for the on-screen keyboard; this scrolls just enough to
 * leave the caret's line its room.
 */
function keepCaretInSight(field: HTMLTextAreaElement) {
  const line = caretLine(field);
  const lowest = field.scrollTop + field.clientHeight - line.room;
  const highest = field.scrollTop + line.room;

  if (line.bottom > lowest) {
    field.scrollTop += line.bottom - lowest;
  } else if (line.top < highest) {
    field.scrollTop -= highest - line.top;
  }
}

export function useTextareaScroll(ref: RefObject<HTMLTextAreaElement | null>) {
  useLayoutEffect(() => {
    const field = ref.current;

    if (field) {
      markEdges(field);
    }
  });

  useLayoutEffect(() => {
    const field = ref.current;

    if (!field) {
      return;
    }

    const update = () => markEdges(field);

    const reveal = () => {
      if (field.matches(":focus")) {
        if (field.selectionStart === field.value.length) {
          field.scrollTop = field.scrollHeight;
        } else if (field.scrollHeight > field.clientHeight) {
          keepCaretInSight(field);
        }
      }

      update();
    };

    const observer = new ResizeObserver(reveal);
    observer.observe(field);
    field.addEventListener("scroll", update);
    field.addEventListener("input", reveal);
    field.addEventListener("selectionchange", reveal);

    return () => {
      observer.disconnect();
      field.removeEventListener("scroll", update);
      field.removeEventListener("input", reveal);
      field.removeEventListener("selectionchange", reveal);
    };
  }, [ref]);
}

/** A field waiting on its submit takes `readOnly`, not `disabled`, so keyboard focus isn't dropped to the page. */
function Textarea({ className, ref, ...props }: ComponentProps<"textarea">) {
  const field = useRef<HTMLTextAreaElement>(null);
  useTextareaScroll(field);
  const kept = useKeptTyping(props);

  const charactersLeft = useCharactersLeft<HTMLTextAreaElement>(props, {
    blockEnd: "var(--field-padding, 0.75rem)",
    lines: "many",
  });

  return (
    <>
      <textarea
        className={cn(
          "border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 scroll-fade-y flex field-sizing-content min-h-16 w-full resize-none rounded-lg border px-3 py-3 text-(length:--field-text) transition-colors outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-[3px]",
          className,
          charactersLeft.className,
        )}
        data-slot="textarea"
        ref={mergeRefs(field, ref)}
        {...props}
        {...charactersLeft.field}
        {...kept}
      />
      {charactersLeft.hint}
    </>
  );
}

export { Textarea };
