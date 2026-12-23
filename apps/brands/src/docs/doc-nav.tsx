import { Link } from "@/i18n/navigation";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { type getDocMap } from "./doc-map";
import { type DocSlug, getDocPath } from "./slugs";

/** In English like the guide itself. */
const GUIDE_NAME = "Docs";
const FIRST_PAGE = "Overview";
const PAGES_ID = "docs-pages";

type NavProps = { current: DocSlug; map: ReturnType<typeof getDocMap> };

function DocNavLink({ current, name, slug }: { current: DocSlug; name: string; slug: DocSlug }) {
  return (
    <Link aria-current={slug === current ? "page" : undefined} href={getDocPath(slug)}>
      {name}
    </Link>
  );
}

function DocNavLinks({ current, map }: NavProps) {
  return (
    <>
      <DocNavLink current={current} name={FIRST_PAGE} slug="index" />
      {map.map(({ pages, title }) => (
        <div key={title}>
          <p>{title}</p>
          {pages.map(({ name, slug }) => (
            <DocNavLink current={current} key={slug} name={name} slug={slug} />
          ))}
        </div>
      ))}
    </>
  );
}

/** The guide's pages, beside the text on a laptop. */
export function DocNav({ current, map }: NavProps) {
  return (
    <nav aria-label={GUIDE_NAME} className="brands-doc-nav" lang="en">
      <DocNavLinks current={current} map={map} />
    </nav>
  );
}

/** On a phone, a bar that stays under the header names the page and opens the list over it. */
export function DocNavBar({ current, map }: NavProps) {
  const name = map.flatMap(({ pages }) => pages).find(({ slug }) => slug === current)?.name;

  return (
    <div className="brands-doc-bar" lang="en">
      <button popoverTarget={PAGES_ID} type="button">
        <span className="st-wrap">
          <span>
            <span className="brands-doc-bar-guide">{GUIDE_NAME}</span>
            {name ?? FIRST_PAGE}
          </span>
          <FoldChevron />
        </span>
      </button>
      <nav
        aria-label={GUIDE_NAME}
        className="brands-doc-nav brands-doc-sheet"
        id={PAGES_ID}
        popover="auto"
      >
        <div className="st-wrap">
          <DocNavLinks current={current} map={map} />
        </div>
      </nav>
    </div>
  );
}
