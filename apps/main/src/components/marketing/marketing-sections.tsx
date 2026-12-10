import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { type FeatureSlug, type MarketingSlug } from "@/lib/public/marketing-pages";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { FeatureCard, FeatureLink } from "./feature-links";
import { type MarketingScene, SceneBlock } from "./marketing-stage";

export type MarketingBeat = MarketingScene & {
  body?: string;
  /** Replaces the stage and its caption, such as with chips that swap the screen. */
  stage?: ReactNode;
  /** On a solution page, the feature the beat's screen belongs to. */
  feature?: FeatureSlug;
  headline: string;
};

export function FeatureBeat({
  beat,
  first,
  slug,
}: {
  beat: MarketingBeat;
  first: boolean;
  slug: MarketingSlug;
}) {
  if (first) {
    return (
      <section className={cn(PUBLIC_CONTAINER_CLASS, "py-16 lg:py-24")}>
        <div className="max-w-column">
          <h2 className="text-headline">{beat.headline}</h2>
          {beat.body && <p className="text-lead mt-4">{beat.body}</p>}
        </div>
        <div className="mt-8 lg:mt-12">
          {beat.stage ?? (
            <SceneBlock
              scene={beat}
              slug={slug}
              stageClassName="h-[26rem] sm:h-[32rem] lg:h-[36rem]"
            />
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      className={cn(
        PUBLIC_CONTAINER_CLASS,
        "grid gap-8 py-16 lg:grid-cols-12 lg:items-center lg:gap-16 lg:py-24",
      )}
    >
      <div className="min-w-0 lg:col-span-5">
        <h2 className="text-headline">{beat.headline}</h2>
        {beat.body && <p className="text-lead mt-4">{beat.body}</p>}
      </div>
      <div className="min-w-0 lg:col-span-7">
        {beat.stage ?? (
          <SceneBlock scene={beat} slug={slug} stageClassName="h-[24rem] sm:h-[28rem]" />
        )}
      </div>
    </section>
  );
}

export function SolutionBeat({ beat, slug }: { beat: MarketingBeat; slug: MarketingSlug }) {
  return (
    <section
      className={cn(
        PUBLIC_CONTAINER_CLASS,
        "grid gap-8 py-16 lg:grid-cols-12 lg:items-center lg:gap-16 lg:py-24",
      )}
    >
      <div className="min-w-0 lg:col-span-5">
        <h2 className="text-headline">{beat.headline}</h2>
        {beat.body && <p className="text-lead mt-4">{beat.body}</p>}
        {beat.feature && <FeatureLink className="-mx-3 mt-5 w-fit pe-4" slug={beat.feature} />}
      </div>
      <SceneBlock
        className="lg:col-span-7"
        scene={beat}
        slug={slug}
        stageClassName="h-[24rem] sm:h-[28rem]"
      />
    </section>
  );
}

export async function SeeAlso({ slugs }: { slugs: readonly FeatureSlug[] }) {
  const t = await getExtracted("marketing");

  return (
    <section
      aria-labelledby="see-also-title"
      className={cn(PUBLIC_CONTAINER_CLASS, "py-16 lg:py-24")}
    >
      <h2 className="text-headline" id="see-also-title">
        {t({ description: "Heading above cards linking to other features.", message: "See also" })}
      </h2>
      <ul className="mt-8 grid grid-cols-3 gap-x-3 gap-y-8 sm:gap-x-4 lg:gap-x-6">
        {slugs.map((slug) => (
          <FeatureCard key={slug} slug={slug} />
        ))}
      </ul>
    </section>
  );
}

export async function ExploreFeatures({ slugs }: { slugs: readonly FeatureSlug[] }) {
  const t = await getExtracted("marketing");

  return (
    <section
      aria-labelledby="explore-title"
      className={cn(PUBLIC_CONTAINER_CLASS, "py-16 lg:py-24")}
    >
      <h2 className="text-headline" id="explore-title">
        {t("Explore the features")}
      </h2>
      <ul className="mt-8 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
        {slugs.map((slug) => (
          <li key={slug}>
            <FeatureLink className="-mx-3" slug={slug} />
          </li>
        ))}
      </ul>
    </section>
  );
}
