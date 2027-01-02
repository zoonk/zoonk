import { getTextDirection } from "@zoonk/utils/right-to-left";

/** Words in the language being learned, run the way it's read and placed where the page's own text is. */
export function TaughtText({
  language,
  ...props
}: Omit<React.ComponentProps<"span">, "dir" | "lang"> & { language: string }) {
  return <span dir={getTextDirection(language)} lang={language} {...props} />;
}
