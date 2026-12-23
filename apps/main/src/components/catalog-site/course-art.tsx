import { getDefaultChapterImage } from "@/lib/catalog/default-images";
import { type Subject } from "@zoonk/learn/_components/subject-label";
import { LanguageFlag, hasLanguageFlag } from "@zoonk/ui/components/language-flag";
import { cn } from "@zoonk/ui/lib/utils";
import Image from "next/image";
import { type CSSProperties } from "react";

/** The size every course's picture is drawn at. */
const ART_PIXELS = 1024;

/**
 * A course's picture lying on its poster: a language's flag, else the course's own object, else its
 * instrument's, else its subject's. Objects are drawn on white, which the light fields take away; a
 * deep or a dark field shows them on a white tile. An instrument's is a card. Decoration: the title
 * beside it names the course.
 */
export function CourseArt({
  className,
  course,
  eager = false,
  instrumentArt = null,
  sizes,
  style,
  subject,
}: {
  className?: string;
  course: { imageUrl: string | null; targetLanguage: string | null };
  eager?: boolean;
  /** From `getInstrumentArt`, which only the server can read. */
  instrumentArt?: string | null;
  sizes: string;
  style?: CSSProperties;
  subject: Subject;
}) {
  if (hasLanguageFlag(course.targetLanguage)) {
    return (
      <span aria-hidden="true" className={cn("st-art", className)} data-flag style={style}>
        <LanguageFlag language={course.targetLanguage} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn("st-art", className)}
      data-drawing={instrumentArt && !course.imageUrl ? true : undefined}
      style={style}
    >
      <Image
        alt=""
        fetchPriority={eager ? "high" : undefined}
        height={ART_PIXELS}
        loading={eager ? "eager" : undefined}
        sizes={sizes}
        src={
          course.imageUrl ??
          instrumentArt ??
          getDefaultChapterImage({ categories: [{ category: subject }] })
        }
        width={ART_PIXELS}
      />
    </span>
  );
}
