"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";

export function useLessonPlayerHref(): (lessonId: string) => string {
  const locale = useAppLocale();
  return (lessonId) => getPathname({ href: `/learn/${lessonId}`, locale });
}
