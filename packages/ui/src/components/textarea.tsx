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
      if (field.matches(":focus") && field.selectionStart === field.value.length) {
        field.scrollTop = field.scrollHeight;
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
