import { type CourseCategory } from "@zoonk/utils/categories";
import { getExtracted } from "next-intl/server";
import { CATEGORY_ICONS, type CategoryInfo } from "./category-icons";

export async function getCategories(locale?: string): Promise<CategoryInfo[]> {
  const t = await getExtracted(locale === undefined ? undefined : { locale });

  return [
    { icon: CATEGORY_ICONS.arts, key: "arts", label: t("Arts") },
    { icon: CATEGORY_ICONS.business, key: "business", label: t("Business") },
    { icon: CATEGORY_ICONS.communication, key: "communication", label: t("Communication") },
    { icon: CATEGORY_ICONS.culture, key: "culture", label: t("Culture") },
    { icon: CATEGORY_ICONS.economics, key: "economics", label: t("Economics") },
    { icon: CATEGORY_ICONS.engineering, key: "engineering", label: t("Engineering") },
    { icon: CATEGORY_ICONS.exams, key: "exams", label: t("Exams") },
    { icon: CATEGORY_ICONS.geography, key: "geography", label: t("Geography") },
    { icon: CATEGORY_ICONS.health, key: "health", label: t("Health") },
    { icon: CATEGORY_ICONS.history, key: "history", label: t("History") },
    {
      icon: CATEGORY_ICONS.languages,
      key: "languages",
      label: t({
        description: "[language-subject] Languages to learn, as a subject.",
        message: "Languages",
      }),
    },
    { icon: CATEGORY_ICONS.law, key: "law", label: t("Law") },
    { icon: CATEGORY_ICONS.math, key: "math", label: t("Math") },
    { icon: CATEGORY_ICONS.science, key: "science", label: t("Science") },
    { icon: CATEGORY_ICONS.society, key: "society", label: t("Society") },
    { icon: CATEGORY_ICONS.tech, key: "tech", label: t("Technology") },
  ];
}

async function getCategoryLabel(category: CourseCategory): Promise<string> {
  const categories = await getCategories();

  return categories.find((cat) => cat.key === category)?.label ?? "";
}

export async function getCategoryMeta(params: { category: CourseCategory }) {
  const t = await getExtracted();
  const label = await getCategoryLabel(params.category);

  return {
    description: t(
      "Online {category} courses with short interactive lessons and a study plan that starts from what you already know. Start free.",
      { category: label },
    ),
    title: t({
      description:
        "A search result's title for the courses of one category. {category} is its name, such as “Science” or “Languages”.",
      message: "{category} courses online",
      values: { category: label },
    }),
  };
}

/** The catalog's heading above every course, which its share card shows too. */
export async function getCatalogTitle(locale?: string): Promise<string> {
  const t = await getExtracted(locale === undefined ? undefined : { locale });
  return t("Explore courses");
}

export async function getCategoryTitles(locale?: string): Promise<Record<string, string>> {
  const t = await getExtracted(locale === undefined ? undefined : { locale });
  const categories = await getCategories(locale);

  return Object.fromEntries(
    categories.map(({ key, label }) => [key, t("Courses in {category}", { category: label })]),
  );
}

export async function getCategoryNames(locale?: string): Promise<Record<string, string>> {
  const categories = await getCategories(locale);
  return Object.fromEntries(categories.map(({ key, label }) => [key, label]));
}
