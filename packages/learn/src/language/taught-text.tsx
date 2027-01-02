import { cn } from "@zoonk/ui/lib/utils";
import { getTextDirection } from "@zoonk/utils/right-to-left";

/**
 * Words in the language being learned, run the way it's read and placed where the page's own text
 * is. A title's tight spacing is set for Latin letters: it makes Hebrew ones touch and pulls Arabic's
 * joined ones apart.
 */
export function TaughtText({
  className,
  language,
  ...props
}: Omit<React.ComponentProps<"span">, "dir" | "lang"> & { language: string }) {
  const direction = getTextDirection(language);

  return (
    <span
      className={cn(direction === "rtl" && "tracking-normal", className) || undefined}
      dir={direction}
      lang={language}
      {...props}
    />
  );
}
