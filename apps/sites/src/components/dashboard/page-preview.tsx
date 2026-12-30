"use client";

import { type PageParts } from "@zoonk/core/brands/sites/site-content";
import { CompanyName } from "@zoonk/learner-web/company/company-home-link";
import { CompanyFront } from "../company-front";

export type PreviewedPage = PageParts & {
  /** Its own website, such as `acme.com`. */
  website: string | null;
};

/** The company's page in small, with what's typed beside it. It's a picture: nothing in it can be pressed. */
export function PagePreview({
  color,
  line,
  links,
  logo,
  name,
  page: { allCourses, companyCourses, products, topics, website },
}: {
  color: string | null;
  line: string | null;
  links: readonly string[];
  logo: string | null;
  name: string;
  page: PreviewedPage;
}) {
  return (
    <div
      aria-hidden="true"
      className="bg-background max-h-160 overflow-hidden rounded-xl mask-b-from-85% shadow-sm select-none"
      inert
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
    </div>
  );
}
