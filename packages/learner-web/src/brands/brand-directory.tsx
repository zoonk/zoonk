"use client";

import { getBrandWords } from "@zoonk/core/brands/directory/brand-words";
import {
  type BrandSummary,
  type FollowedBrand,
  type FollowedProduct,
} from "@zoonk/core/brands/directory/contract";
import { type FollowedPerson } from "@zoonk/core/people/following/contract";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { normalizeString } from "@zoonk/utils/string";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, createContext, use, useDeferredValue, useState } from "react";
import { PROFILE_CARD_LINK_CLASS, PROFILE_CARD_TITLE_CLASS } from "../company/course-card";
import { Link } from "../i18n/navigation";
import { FollowedPersonCard } from "../people/followed-person-card";
import { VerifiedMark } from "../profile/verified-mark";
import { BrandMark } from "./brand-mark";
import { NewMark, getNewsHref, useNewsTitle } from "./brand-newness";
import { type FollowTarget, sendNewsSeen } from "./follow-request";

type ListedBrand = BrandSummary & { isListed: boolean; productNames: string[] };

const GRID_CLASS = "grid items-center gap-x-10 gap-y-7 sm:grid-cols-2 xl:grid-cols-3";
const MARK_CLASS = "size-12";
const PENDING_ROWS = ["one", "two", "three", "four", "five", "six"];

const SearchContext = createContext("");

/** Each word someone types has to be in the name of the brand or of something it makes. */
function useIsFound() {
  const words = normalizeString(use(SearchContext));

  return (brand: { name: string; productNames: readonly string[] }) =>
    getBrandWords(brand).includes(words);
}

function BrandCard({
  end,
  href,
  isVerified = false,
  line,
  mark,
  name,
  onClick,
}: {
  end?: ReactNode;
  href: string;
  isVerified?: boolean;
  line: string | null;
  mark: ReactNode;
  name: string;
  onClick?: () => void;
}) {
  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, "items-center gap-4")}
      href={href}
      onClick={onClick}
    >
      {mark}
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={PROFILE_CARD_TITLE_CLASS}>{name}</span>
          {isVerified && <VerifiedMark className="size-4" />}
          {end}
        </span>
        {line && (
          <span className="text-muted-foreground text-compact line-clamp-2 text-pretty">
            {line}
          </span>
        )}
      </span>
    </Link>
  );
}

/**
 * What someone follows, people after companies and the newest news first, each with that news in the
 * place of its line. It comes apart from the list of every brand, which is the same for everyone.
 */
export function FollowedBrands({
  brands,
  people,
  products,
}: {
  brands: readonly FollowedBrand[];
  people: readonly FollowedPerson[];
  products: readonly FollowedProduct[];
}) {
  const t = useExtracted();
  const toNewsTitle = useNewsTitle();
  const isFound = useIsFound();
  const metPeople = people.filter(({ name }) => isFound({ name, productNames: [] }));

  const cards = [
    ...brands
      .filter((brand) => isFound(brand))
      .map((brand) => ({
        ...brand,
        href: getNewsHref(brand),
        isVerified: brand.isVerified,
        mark: <BrandMark brand={brand} className={MARK_CLASS} />,
        target: { id: brand.id, kind: "brand" } satisfies FollowTarget,
      })),
    ...products
      .filter(({ brand, name }) => isFound({ name: brand.name, productNames: [name] }))
      .map((product) => ({
        ...product,
        href: product.isNew
          ? getNewsHref({ ...product, slug: product.brand.slug })
          : `/b/${product.brand.slug}/products/${product.slug}`,
        isVerified: false,
        mark: <ProductMark className={MARK_CLASS} image={product.imageUrl} name={product.name} />,
        target: { id: product.id, kind: "product" } satisfies FollowTarget,
      })),
  ];

  return (
    (cards.length > 0 || metPeople.length > 0) && (
      <section className="flex flex-col gap-5" data-followed="">
        <PageSectionTitle>
          {t({
            description: "Over the brands, products and people the person follows.",
            message: "Following",
          })}
        </PageSectionTitle>
        <ul className={GRID_CLASS}>
          {cards.map(({ href, id, isNew, isVerified, line, mark, name, news, target }) => (
            <li key={id}>
              <BrandCard
                end={isNew && <NewMark />}
                href={href}
                isVerified={isVerified}
                line={news ? toNewsTitle(news) : line}
                mark={mark}
                name={name}
                onClick={isNew ? () => sendNewsSeen(target) : undefined}
              />
            </li>
          ))}
          {metPeople.map((person) => (
            <li key={person.username}>
              <FollowedPersonCard person={person} />
            </li>
          ))}
        </ul>
      </section>
    )
  );
}

/**
 * Holds the list back for whoever has a session until it's known what goes over it, so nothing moves
 * down under a press. Anyone else sees the list from the first paint.
 */
export function FollowedBrandsPending() {
  return (
    <div
      aria-hidden="true"
      className={cn(GRID_CLASS, "signed-in:grid hidden")}
      data-follows-pending=""
    >
      {PENDING_ROWS.map((row) => (
        <div className="flex items-center gap-4" key={row}>
          <Skeleton className="size-12 shrink-0 rounded-[22%]" />
          <div className="flex w-full flex-col gap-2">
            <Skeleton className="h-4 w-28 rounded-sm" />
            <Skeleton className="h-3.5 w-4/5 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}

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
    <SearchContext value={query}>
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
          <ul className={GRID_CLASS}>
            {shown.map((brand) => (
              <li key={brand.id}>
                <BrandCard
                  href={`/b/${brand.slug}`}
                  isVerified={brand.isVerified}
                  line={brand.line}
                  mark={<BrandMark brand={brand} className={MARK_CLASS} />}
                  name={brand.name}
                />
              </li>
            ))}
          </ul>
        ) : (
          <NoBrand query={query} />
        )}
      </section>
    </SearchContext>
  );
}
