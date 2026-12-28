"use client";

import { getBrandWords } from "@zoonk/core/brands/directory/brand-words";
import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { normalizeString } from "@zoonk/utils/string";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useDeferredValue, useState } from "react";
import { Link } from "../i18n/navigation";
import { BRAND_GRID_CLASS, BRAND_MARK_CLASS, BrandCard } from "./brand-card";
import { BrandMark } from "./brand-mark";
import { BrandSearchContext } from "./brand-search-context";

type ListedBrand = BrandSummary & { isListed: boolean; productNames: string[] };

function NoBrand({ query }: { query: string }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col items-start gap-4" role="status">
      <p className="text-sm">
        {query
          ? t({
              description:
                "Shown when no brand on the list matches what the visitor typed in its search. {query} is what they typed.",
              message: "“{query}” isn’t here yet.",
              values: { query },
            })
          : t("No brands here yet.")}
      </p>
      <Link className={buttonVariants({ variant: "outline" })} href="/start">
        {t("Start a goal")}
      </Link>
    </div>
  );
}

/** Every brand with a page, and `followed`, the reader's own, over them. */
export function BrandDirectory({
  brands,
  followed,
}: {
  brands: readonly ListedBrand[];
  followed: ReactNode;
}) {
  const t = useExtracted();
  const [typed, setTyped] = useState("");
  const query = useDeferredValue(typed).trim();
  const words = normalizeString(query);

  const shown = brands.filter((brand) =>
    words ? getBrandWords(brand).includes(words) : brand.isListed,
  );

  return (
    <BrandSearchContext value={query}>
      <InputGroup className="lg:w-96">
        <InputGroupAddon>
          <SearchIcon aria-hidden="true" />
        </InputGroupAddon>
        <InputGroupInput
          aria-label={t("Search brands")}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => setTyped(event.target.value)}
          placeholder={t({
            description: "In the empty field that searches the list of brands.",
            message: "Brand or product",
          })}
          type="search"
          value={typed}
        />
      </InputGroup>
      {followed}
      <section
        aria-label={t("Brands")}
        className="signed-in:[[data-follows-pending]~&]:hidden flex flex-col gap-5"
      >
        <PageSectionTitle className="hidden [[data-followed]~*>&]:block">
          {t({
            description: "Over the list of every brand, under the ones the person follows.",
            message: "All brands",
          })}
        </PageSectionTitle>
        {shown.length > 0 ? (
          <ul className={BRAND_GRID_CLASS}>
            {shown.map((brand) => (
              <li key={brand.id}>
                <BrandCard
                  href={`/b/${brand.slug}`}
                  isVerified={brand.isVerified}
                  line={brand.line}
                  mark={<BrandMark brand={brand} className={BRAND_MARK_CLASS} />}
                  name={brand.name}
                />
              </li>
            ))}
          </ul>
        ) : (
          <NoBrand query={query} />
        )}
      </section>
    </BrandSearchContext>
  );
}
