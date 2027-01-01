import { type CodeFence } from "@zoonk/utils/code-fence";
import { ProgramOutput } from "./program-output";

/** Code where nothing scrolls and nobody copies it, such as paper: its lines wrap, in one color. */
export function PlainCode({ code, title }: Pick<CodeFence, "code" | "title">) {
  return (
    <figure className="flex min-w-0 flex-col gap-1 border-s-2 ps-3" data-slot="plain-code">
      {title && (
        <figcaption
          className="font-code text-muted-foreground text-sm wrap-anywhere"
          dir="ltr"
          translate="no"
        >
          {title}
        </figcaption>
      )}
      <ProgramOutput text={code} />
    </figure>
  );
}
