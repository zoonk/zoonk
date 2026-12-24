import { CourseArt, useFirstShelf } from "@/components/shelves";
import { getCompanyPath } from "@/lib/company-paths";
import { LIBRARY_PATH, getShelfCoursePath } from "@/lib/library-paths";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SHELF_GRID_CLASS, SHELF_NAME_CLASS, SHELF_TILE_CLASS } from "./shelf-tile";

/** Some of zoonk.com's courses among the company's own, and the way to any other. */
export function CourseShelf({ company }: { company: string }) {
  const t = useExtracted();
  const courses = useFirstShelf();

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description: "Title over some of Zoonk's courses, on the page of a company's courses.",
            message: "From Zoonk",
          })}
        </PageSectionTitle>
        <LearnLink
          className={buttonVariants({
            className: "edge -me-(--edge-pull)",
            size: "sm",
            variant: "ghost",
          })}
          href={getCompanyPath(company, LIBRARY_PATH)}
        >
          {t({
            description: "[navigation-action] Opens all of Zoonk's courses, beside a few of them.",
            message: "Any subject",
          })}
          <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
        </LearnLink>
      </PageSectionHeader>
      <div className={SHELF_GRID_CLASS}>
        {courses.map(({ art, name }) => (
          <LearnLink
            className={SHELF_TILE_CLASS}
            href={getShelfCoursePath({ company, name })}
            key={name}
          >
            <span className={SHELF_NAME_CLASS}>{name}</span>
            <CourseArt art={art} />
          </LearnLink>
        ))}
      </div>
    </PageSection>
  );
}
