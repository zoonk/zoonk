"use client";

import { GoalForm } from "@/components/public/goal-form";
import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { CompanyMark } from "@zoonk/learn/company/company-mark";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteBar, SiteBarField, SiteBarSubmit } from "@zoonk/ui/components/site-bar";
import { normalizeString } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { type ReactNode, createContext, use, useDeferredValue, useState } from "react";

type ListedBrand = BrandSummary & { match: string };

const LIST_ID = "brand-list";
const FIELD_ID = "brand-search";
const NO_MATCH_FORM_ID = "brand-no-match-goal";

const SearchContext = createContext<{ query: string; setQuery: (query: string) => void }>({
  query: "",
  setQuery: () => null,
});

/** The box in the first screen filters the list in the next one. */
export function BrandSearch({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  return <SearchContext value={{ query, setQuery }}>{children}</SearchContext>;
}

/** "I use" and a thing or a brand. Each letter filters the list, and the press goes down to it. */
export function BrandSearchBox() {
  const t = useExtracted();
  const { query, setQuery } = use(SearchContext);

  return (
    <div className="st-start">
      <SiteBar
        action={`#${LIST_ID}`}
        onSubmit={(event) => {
          event.preventDefault();
          document.querySelector(`#${LIST_ID}`)?.scrollIntoView();
        }}
      >
        <SiteBarField
          enterKeyHint="search"
          id={FIELD_ID}
          label={t({
            description:
              "Starts the sentence a visitor finishes in the search box on the page that lists brands, such as “I use my camera”.",
            message: "I use",
          })}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t({
            description:
              "The gray example after “I use” in the search box on the page that lists brands.",
            message: "my camera, my booking app…",
          })}
          type="search"
          value={query}
        />
        <SiteBarSubmit>
          {t({ description: "The button that searches the list of brands.", message: "Find it" })}
        </SiteBarSubmit>
      </SiteBar>
    </div>
  );
}

function BrandItem({ brand }: { brand: ListedBrand }) {
  const t = useExtracted();
  const line = brand.kind === "zoonk" ? t("Made by Zoonk") : brand.line;

  return (
    <li>
      <Link className="st-brand" href={`/b/${brand.slug}`}>
        <CompanyMark
          className={
            brand.kind === "zoonk" ? "st-brand-mark bg-muted text-foreground" : "st-brand-mark"
          }
          color={brand.color}
          logo={brand.logo}
          name={brand.name}
        />
        <span className="st-brand-words">
          <b>{brand.name}</b>
          {line && <span>{line}</span>}
        </span>
      </Link>
    </li>
  );
}

/** Nobody on the list makes it: a plan doesn't need them to be, so the goal box answers. */
function NoBrand({
  example,
  goalAction,
  query,
}: {
  example: string;
  goalAction: string;
  query: string;
}) {
  const t = useExtracted();

  return (
    <div className="st-nomatch" role="status">
      <h2 className="st-nomatch-title">
        {t({
          description:
            "Shown when no brand on the list matches what the visitor typed in its search. {query} is what they typed.",
          message: "“{query}” isn’t here yet.",
          values: { query },
        })}
      </h2>
      <p className="st-lead">{t("Say what you want to do with it, and we’ll build your plan.")}</p>
      <GoalForm action={goalAction} example={example} id={NO_MATCH_FORM_ID} />
    </div>
  );
}

export function BrandList({
  brands,
  example,
  goalAction,
}: {
  brands: readonly ListedBrand[];
  example: string;
  goalAction: string;
}) {
  const t = useExtracted();
  const query = useDeferredValue(use(SearchContext).query).trim();
  const words = normalizeString(query);
  const shown = words ? brands.filter((brand) => brand.match.includes(words)) : brands;

  return (
    <div className="st-brand-list" id={LIST_ID}>
      {shown.length === 0 ? (
        <NoBrand example={example} goalAction={goalAction} query={query} />
      ) : (
        <ul aria-label={t("Brands")} className="st-brands">
          {shown.map((brand) => (
            <BrandItem brand={brand} key={brand.id} />
          ))}
        </ul>
      )}
    </div>
  );
}
