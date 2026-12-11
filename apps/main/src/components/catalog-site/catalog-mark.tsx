import { LanguageFlag, hasLanguageFlag } from "@zoonk/ui/components/language-flag";
import { cn } from "@zoonk/ui/lib/utils";
import Image from "next/image";

/** The largest a mark is drawn: beside a course page's headline. */
const MARK_PIXELS = 112;

/**
 * A course's own picture on the public site: a language's flag in its ring, or the course's icon with
 * the white margin it is drawn with trimmed, so marks of different courses read the same size. Its
 * size comes from `--mark` (48px by default); beside a headline it follows the type. Decoration: the
 * title beside it names the course.
 */
export function CatalogMark({
  className,
  course,
}: {
  className?: string;
  course: { imageUrl: string | null; targetLanguage: string | null };
}) {
  if (hasLanguageFlag(course.targetLanguage)) {
    return (
      <span aria-hidden="true" className={cn("st-cmark", className)} data-flag>
        <LanguageFlag language={course.targetLanguage} />
      </span>
    );
  }

  if (!course.imageUrl) {
    return null;
  }

  return (
    <span aria-hidden="true" className={cn("st-cmark", className)}>
      <Image alt="" height={MARK_PIXELS} src={course.imageUrl} width={MARK_PIXELS} />
    </span>
  );
}
