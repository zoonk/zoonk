import { cn } from "@zoonk/ui/lib/utils";
import { NeedFieldFiles, NeedFieldInput, NeedFieldSubmit } from "./need-field-parts";

const FRAME_CLASS =
  "bg-card inset-ring-input has-[input:focus-visible]:inset-ring-ring has-[input:focus-visible]:ring-ring/50 rounded-xl inset-ring transition-shadow has-[input:focus-visible]:ring-[3px] motion-reduce:transition-none";

/**
 * One sentence somebody finishes: "Our team needs …". A plain form, so it sends before any script
 * loads, and nothing is spent by typing in it.
 */
export function NeedField({
  accept,
  action,
  className,
  defaultValue,
  id,
  label,
  placeholder,
  shortLabel,
  size = "line",
}: {
  /** What its paperclip takes, sent as `files`. Left out, it has none. */
  accept?: string;
  /** An address, which it posts to, or a function. The words arrive as `need`. */
  action: ((data: FormData) => Promise<void> | void) | string;
  className?: string;
  defaultValue?: string;
  id: string;
  /** The sentence's start. In a `large` one the page's title says it, so it's only read aloud. */
  label: string;
  /** How the sentence could end. */
  placeholder: string;
  /** For a phone, where the whole start leaves no room to type. */
  shortLabel?: string;
  size?: "large" | "line";
}) {
  const isLarge = size === "large";
  const isPosted = typeof action === "string";
  // React sends a function its own way, and refuses a method beside it.
  const sending = isPosted ? ({ encType: "multipart/form-data", method: "post" } as const) : {};

  return (
    <form
      action={action}
      className={cn("@container/need", className)}
      data-slot="need-field"
      {...sending}
    >
      <div
        className={cn(
          FRAME_CLASS,
          "flex flex-wrap items-center gap-x-2",
          isLarge
            ? "p-4 @xl/need:py-3 @xl/need:ps-6 @xl/need:pe-3"
            : "py-2 ps-4 pe-2 @xl/need:py-3 @xl/need:ps-5 @xl/need:pe-3",
        )}
      >
        <div
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 text-base @xl/need:text-lg",
            isLarge && "basis-full text-lg @xl/need:basis-0 @xl/need:text-xl",
          )}
        >
          <label className={isLarge ? "sr-only" : "shrink-0 font-medium"} htmlFor={id}>
            {shortLabel ? (
              <>
                <span className="@xl/need:hidden">{shortLabel}</span>
                <span className="hidden @xl/need:inline">{label}</span>
              </>
            ) : (
              label
            )}
          </label>
          <NeedFieldInput defaultValue={defaultValue} id={id} placeholder={placeholder} />
        </div>
        {accept && <NeedFieldFiles accept={accept} isLarge={isLarge} />}
        <NeedFieldSubmit isLarge={isLarge} isPosted={isPosted} />
      </div>
    </form>
  );
}
