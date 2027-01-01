import { readBrand } from "@/lib/brands/read-brand";
import { CompanyLessons } from "@zoonk/learner-web/company/company-lessons";

/**
 * Every lesson, over the page and each of its topics, which only say which topic is open: going
 * between them loads nothing.
 */
export default async function BrandLessonsLayout({
  children,
  params,
}: LayoutProps<"/[lang]/b/[brandSlug]">) {
  const { brand } = await readBrand(params);

  if (!brand) {
    return null;
  }

  const { allCourses, color, companyCourses, domain, isClaimed, name, products, slug, topics } =
    brand;

  return (
    <>
      <CompanyLessons
        color={color}
        company={isClaimed ? { name, slug } : null}
        courses={allCourses}
        home={`/b/${slug}`}
        isUnclaimed={!isClaimed}
        lessons={companyCourses}
        products={products}
        topics={topics}
        website={domain}
      />
      {children}
    </>
  );
}
