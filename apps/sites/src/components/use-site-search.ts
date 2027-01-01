"use client";

import { readSearchedAction } from "@/lib/page-actions";
import { isCourse } from "@zoonk/core/brands/lessons/course-lessons";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { findCourses, indexCourses } from "@zoonk/learner-web/company/find-courses";
import { type FinderEntry, toFinderEntries } from "@zoonk/learner-web/company/finder-entries";
import { getCourseHref, getLessonHref } from "@zoonk/learner-web/company/lesson-href";
import { useLessonWords } from "@zoonk/learner-web/company/use-lesson-words";
import { MIN_QUERY_LENGTH } from "@zoonk/ui/hooks/use-command-palette";
import { safeAsync } from "@zoonk/utils/error";
import { BookOpenIcon, type LucideIcon, PackageIcon } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";

type Searched = NonNullable<Awaited<ReturnType<typeof readSearchedAction>>>;

type Product = Searched["products"][number];

type FoundItem = { href: string; icon: LucideIcon; id: string; label: string };

export type FoundOnSite = Record<"courses" | "lessons" | "products", FoundItem[]>;

const NOTHING: Searched = { lessons: [], products: [] };

const MOST_OF_A_KIND = 5;

function useSearched({ isWanted }: { isWanted: boolean }): Searched {
  const language = useAppLocale();
  const [searched, setSearched] = useState(NOTHING);

  useEffect(() => {
    const leaving = new AbortController();

    const read = async () => {
      const { data } = await safeAsync(() => readSearchedAction(language));

      if (data && !leaving.signal.aborted) {
        setSearched(data);
      }
    };

    if (isWanted) {
      void read();
    }

    return () => leaving.abort();
  }, [isWanted, language]);

  return searched;
}

function toProductEntry(product: Product) {
  return {
    about: [product.line ?? ""],
    id: product.id,
    kind: "product" as const,
    product,
    title: product.name,
    topicId: null,
  };
}

function toProductItem({ id, name, slug }: Product): FoundItem {
  return { href: `/products/${slug}`, icon: PackageIcon, id, label: name };
}

function toLessonItem({
  course,
  id,
  lesson,
}: Extract<FinderEntry, { kind: "company" }>): FoundItem {
  return {
    href: lesson
      ? getLessonHref({ courseSlug: course.slug, home: "", lessonSlug: lesson.slug })
      : getCourseHref({ course, home: "" }),
    icon: BookOpenIcon,
    id,
    label: (lesson ?? course).title,
  };
}

/** What someone's words find on the site, as the search on the company's page finds it. */
export function useSiteSearch({ query, slug }: { query: string; slug: string }): FoundOnSite {
  const language = useAppLocale();
  const words = useDeferredValue(query).trim();
  const isSearching = words.length >= MIN_QUERY_LENGTH;
  const { lessons, products } = useSearched({ isWanted: isSearching });
  const said = useLessonWords({ brandSlug: slug, isWanted: isSearching }).words;

  const index = useMemo(
    () =>
      indexCourses({
        courses: [
          ...toFinderEntries({ courses: [], lessons, words: said }),
          ...products.map((product) => toProductEntry(product)),
        ],
        topics: [],
      }),
    [lessons, products, said],
  );

  return useMemo(() => {
    const found = isSearching
      ? findCourses({ index, language, words }).map(({ course }) => course)
      : [];

    const taught = found.filter((entry) => entry.kind === "company");
    const isWhole = (entry: (typeof taught)[number]) => !entry.lesson && isCourse(entry.course);

    return {
      courses: taught
        .filter((entry) => isWhole(entry))
        .slice(0, MOST_OF_A_KIND)
        .map((entry) => toLessonItem(entry)),
      lessons: taught
        .filter((entry) => !isWhole(entry))
        .slice(0, MOST_OF_A_KIND)
        .map((entry) => toLessonItem(entry)),
      products: found
        .filter((entry) => entry.kind === "product")
        .slice(0, MOST_OF_A_KIND)
        .map(({ product }) => toProductItem(product)),
    };
  }, [index, isSearching, language, words]);
}
