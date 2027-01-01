"use client";

import { type PageParts } from "@zoonk/core/brands/sites/site-content";
import { CompanyName } from "@zoonk/learner-web/company/company-home-link";
import { LookScope } from "@zoonk/ui/patterns/company-page/look-scope";
import { CompanyFront } from "../company-front";

export type PreviewedPage = PageParts & { website: string | null };

export function PagePreview({
  color,
  line,
  links,
  logo,
  look,
  name,
  page: { allCourses, companyCourses, products, topics, website },
  scheme,
}: Pick<React.ComponentProps<typeof LookScope>, "look" | "scheme"> & {
  color: string | null;
  line: string | null;
  links: readonly string[];
  logo: string | null;
  name: string;
  page: PreviewedPage;
}) {
  return (
    <LookScope
      aria-hidden="true"
      className="max-h-160 overflow-hidden rounded-xl shadow-sm select-none"
      inert
      look={look}
      scheme={scheme}
    >
      <div className="flex zoom-[0.6] flex-col gap-8 px-10 py-7">
        <CompanyName company={{ color, logo, name }} />
        <div>
          <CompanyFront
            color={color}
            company={null}
            courses={allCourses}
            home=""
            lessons={companyCourses}
            links={links}
            products={products}
            title={line?.trim() ? line : name}
            topics={topics}
            website={website}
          />
        </div>
      </div>
    </LookScope>
  );
}
