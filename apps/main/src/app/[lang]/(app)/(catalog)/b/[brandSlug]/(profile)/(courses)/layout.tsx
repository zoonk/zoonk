import { readBrand } from "@/lib/brands/read-brand";
import { CourseFinder } from "@zoonk/learner-web/company/course-finder";

/**
 * Every course, over the page and each of its topics, which only say which topic is open: going
 * between them loads nothing.
 */
export default async function BrandCoursesLayout({
  children,
  params,
}: LayoutProps<"/[lang]/b/[brandSlug]">) {
  const { brand } = await readBrand(params);

  return (
    brand && (
      <>
        <CourseFinder
          color={brand.color}
          companySlug={brand.isClaimed ? brand.slug : undefined}
          courses={brand.allCourses}
          home={`/b/${brand.slug}`}
          isFieldFolded
          topics={brand.topics}
        />
        {children}
      </>
    )
  );
}
