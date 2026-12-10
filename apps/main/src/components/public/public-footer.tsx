import {
  getFeatureGroupNames,
  getFeatureNames,
  getSolutionNames,
  getToolGroupName,
  getToolNames,
} from "@/components/marketing/marketing-names";
import { Link } from "@/i18n/navigation";
import {
  FEATURE_GROUPS,
  type FeatureSlug,
  SOLUTION_SLUGS,
  TOOL_SLUGS,
  getFeatureHref,
  getSolutionHref,
} from "@/lib/public/marketing-pages";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";
import { BLOG_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { FooterLanguages } from "./footer-languages";
import { FOOTER_LINKS_CLASS, FOOTER_LINK_CLASS, PUBLIC_CONTAINER_CLASS } from "./landing-styles";
import { PageStartMark } from "./page-start";

/** Read once when the server starts, so rendering never depends on the clock. */
const COPYRIGHT_YEAR = String(new Date().getFullYear());

const GROUP_TITLE_CLASS = "text-foreground flex min-h-9 items-end pb-1 text-sm font-medium";

/** A link that wraps keeps its first line where a one-line neighbor's sits, so rows across columns share lines. */
const LIST_LINK_CLASS =
  "hover:text-foreground focus-visible:ring-ring/50 hit-area relative inline-flex min-h-9 items-start rounded-md py-2 leading-5 outline-none focus-visible:ring-[3px]";

export async function FooterLine({
  centered = false,
  pathname,
}: {
  centered?: boolean;
  pathname?: string;
}) {
  const t = await getExtracted();

  return (
    <div className={cn("flex flex-wrap items-center gap-x-6", centered && "justify-center")}>
      <nav aria-label={t("Footer")} className={cn(FOOTER_LINKS_CLASS, centered && "text-center")}>
        <Link className={FOOTER_LINK_CLASS} href="/courses">
          {t("Courses")}
        </Link>
        <Link className={FOOTER_LINK_CLASS} href="/pricing">
          {t("Pricing")}
        </Link>
        <a className={FOOTER_LINK_CLASS} href={BLOG_URL}>
          {t("Blog")}
        </a>
        <Link className={FOOTER_LINK_CLASS} href="/support">
          {t({ description: "[support] The help area for contacting Zoonk.", message: "Help" })}
        </Link>
        <Link className={FOOTER_LINK_CLASS} href="/privacy">
          {t({
            description: "[policy-link] A public footer link to Zoonk’s privacy policy.",
            message: "Privacy",
          })}
        </Link>
        <Link className={FOOTER_LINK_CLASS} href="/terms">
          {t("Terms")}
        </Link>
      </nav>

      <FooterLanguages pathname={pathname} />

      <p className={cn("flex min-h-11 items-center", !centered && "sm:ml-auto")}>
        {t("© {year} Zoonk", { year: COPYRIGHT_YEAR })}
      </p>
    </div>
  );
}

function FeatureLinks<Slug extends FeatureSlug>({
  names,
  slugs,
}: {
  names: Record<Slug, string | { name: string }>;
  slugs: readonly Slug[];
}) {
  return (
    <ul>
      {slugs.map((slug) => (
        <li key={slug}>
          <Link className={LIST_LINK_CLASS} href={getFeatureHref(slug)}>
            {typeof names[slug] === "string" ? names[slug] : names[slug].name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function FooterLists() {
  const [t, solutions, features, groups, toolGroup, tools] = await Promise.all([
    getExtracted(),
    getSolutionNames(),
    getFeatureNames(),
    getFeatureGroupNames(),
    getToolGroupName(),
    getToolNames(),
  ]);

  return (
    <div className="grid gap-x-8 gap-y-10 sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
      <nav aria-labelledby="footer-solutions">
        <p className={GROUP_TITLE_CLASS} id="footer-solutions">
          {t("Solutions")}
        </p>
        <ul className="grid grid-cols-2 gap-x-6 sm:grid-cols-1">
          {SOLUTION_SLUGS.map((slug) => (
            <li key={slug}>
              <Link className={LIST_LINK_CLASS} href={getSolutionHref(slug)}>
                {solutions[slug].name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label={t("Features")}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
          <div>
            <p className={GROUP_TITLE_CLASS}>{toolGroup}</p>
            <FeatureLinks names={tools} slugs={TOOL_SLUGS} />
          </div>
          {FEATURE_GROUPS.map((group) => (
            <div key={group.id}>
              <p className={GROUP_TITLE_CLASS}>{groups[group.id]}</p>
              <FeatureLinks names={features} slugs={group.slugs} />
            </div>
          ))}
        </div>
      </nav>
    </div>
  );
}

export async function PublicFooter({ pathname }: { pathname?: string }) {
  const t = await getExtracted();

  return (
    <footer className="border-t">
      {/* A phone's start bar would cover the footer's last row. */}
      <PageStartMark />
      <div className={PUBLIC_CONTAINER_CLASS}>
        <div className="text-muted-foreground grid gap-x-7 pt-12 pb-6 text-sm lg:grid-cols-[1.5rem_minmax(0,1fr)] lg:pt-16">
          <span className="flex h-6 items-center">
            <ZoonkLogo className="text-foreground size-6" />
          </span>

          <div className="mt-8 lg:mt-0">
            <FooterLists />

            <p className="mt-10">
              {t({
                description: "A line in the site's footer: the native apps aren't out yet.",
                message: "iPhone and Android apps, coming soon.",
              })}
            </p>

            <div className="mt-4 border-t pt-2">
              <FooterLine pathname={pathname} />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
