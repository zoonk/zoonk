import { type BrandProductSummary } from "@zoonk/core/brands/directory/contract";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { PROFILE_CARD_LINK_CLASS } from "./course-card";

const NAME_CLASS =
  "text-reading leading-snug font-semibold tracking-tight wrap-anywhere decoration-1 underline-offset-4 group-hover:underline";

/** What a company makes, by its real pictures. One without a picture shows its name alone. */
export function ProductPictures({
  home,
  products,
}: {
  home: string;
  products: readonly BrandProductSummary[];
}) {
  const pictured = products.filter(({ imageUrl }) => imageUrl !== null);
  const named = products.filter(({ imageUrl }) => imageUrl === null);

  return (
    <div className="flex flex-col gap-6">
      {pictured.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-6 lg:grid-cols-3 xl:grid-cols-4">
          {pictured.map(({ id, imageUrl, name, slug }) => (
            <li key={id}>
              <LearnLink
                className={cn(PROFILE_CARD_LINK_CLASS, "flex-col gap-2")}
                href={`${home}/products/${slug}`}
              >
                {imageUrl && (
                  <span className="bg-muted/40 relative block aspect-3/2 overflow-hidden rounded-xl border">
                    {/* oxlint-disable-next-line next/no-img-element -- It's a picture we already store at its size. */}
                    <img
                      alt=""
                      className="absolute inset-0 size-full object-cover"
                      src={imageUrl}
                    />
                  </span>
                )}
                <span className={NAME_CLASS}>{name}</span>
              </LearnLink>
            </li>
          ))}
        </ul>
      )}
      {named.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {named.map(({ id, name, slug }) => (
            <li key={id}>
              <LearnLink className={PROFILE_CARD_LINK_CLASS} href={`${home}/products/${slug}`}>
                <span className={NAME_CLASS}>{name}</span>
              </LearnLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
