import { SubjectIcon } from "@zoonk/learn/syllabus/subject-icon";
import { LanguageFlag, hasLanguageFlag } from "@zoonk/ui/components/language-flag";
import { cn } from "@zoonk/ui/lib/utils";
import { getVarietyName } from "@zoonk/utils/language-regions";
import Image from "next/image";

const COURSE_MARK_CLASS = "size-10 shrink-0 rounded-lg";

export function CourseMark({
  align = "center",
  course,
  loading,
  locale,
}: {
  align?: "center" | "start";
  course: { imageUrl: string | null; targetLanguage: string | null };
  loading?: "eager" | "lazy";
  locale: string;
}) {
  if (hasLanguageFlag(course.targetLanguage)) {
    return (
      <span
        className={cn(
          COURSE_MARK_CLASS,
          "grid items-center",
          align === "center" && "justify-items-center",
        )}
      >
        <LanguageFlag
          alt={getVarietyName({ language: course.targetLanguage, userLanguage: locale })}
          className="w-8"
          language={course.targetLanguage}
        />
      </span>
    );
  }

  if (course.imageUrl) {
    return (
      <Image
        alt=""
        className={cn(
          COURSE_MARK_CLASS,
          "object-cover outline-1 -outline-offset-1 outline-black/5 dark:outline-white/10",
        )}
        height={40}
        loading={loading}
        src={course.imageUrl}
        width={40}
      />
    );
  }

  return <SubjectIcon imageUrl={null} size="list" />;
}
