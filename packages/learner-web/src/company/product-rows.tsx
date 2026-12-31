import { type BrandProductSummary } from "@zoonk/core/brands/directory/contract";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { PROFILE_CARD_LINK_CLASS } from "./course-card";

/** What a company makes, each by its picture, its name and what it's for. None has a mark while none has a picture. */
export function ProductRows({
  home,
  products,
}: {
  home: string;
  products: readonly BrandProductSummary[];
}) {
  const hasPictures = products.some(({ imageUrl }) => imageUrl !== null);

  return (
    <ul className="grid gap-6 lg:grid-cols-2 lg:gap-x-12 lg:gap-y-8">
      {products.map(({ id, imageUrl, line, name, slug }) => (
        <li key={id}>
          <LearnLink
            className={cn(PROFILE_CARD_LINK_CLASS, "items-center gap-4 sm:gap-5")}
            href={`${home}/products/${slug}`}
          >
            {hasPictures && (
              <ProductMark
                className="size-16 rounded-xl sm:size-24 sm:rounded-2xl"
                image={imageUrl}
                name={name}
              />
            )}
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-reading leading-snug font-semibold tracking-tight wrap-anywhere decoration-1 underline-offset-4 group-hover:underline sm:text-lg">
                {name}
              </span>
              {line && <span className="text-muted-foreground text-sm text-pretty">{line}</span>}
            </span>
          </LearnLink>
        </li>
      ))}
    </ul>
  );
}
