import { getAppLocale } from "@/i18n/locale";
import { getStill } from "@/lib/public/examples/stills";
import { getHueAttributes } from "@/lib/public/marketing-hues";
import { type MarketingSlug } from "@/lib/public/marketing-pages";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { MarketingStill } from "./marketing-still";

/**
 * The page's hue behind a real screen of the product: edge to edge on a phone, a rounded panel from
 * `sm`. The screen is anchored to the top and runs off the bottom edge, so the stage's height is
 * the part that gives way. `thin` is for a picture that is its own color, such as a mind map.
 */
function MarketingStage({
  children,
  className,
  inset = "wide",
  slug,
}: {
  children: ReactNode;
  className?: string;
  inset?: "thin" | "wide";
  slug: MarketingSlug;
}) {
  return (
    <div
      className={cn(
        "bg-stage relative -mx-4 flex min-w-0 justify-center overflow-hidden sm:mx-0 sm:rounded-[1.75rem]",
        "contrast-more:ring-foreground contrast-more:ring-1 contrast-more:ring-inset",
        inset === "wide" ? "px-6 pt-6 sm:px-10 sm:pt-10" : "px-3 pt-3 sm:px-4 sm:pt-4",
        className,
      )}
      data-slot="marketing-stage"
      {...getHueAttributes(slug)}
    >
      {children}
    </div>
  );
}

/**
 * The product's own surface on a stage, with the one soft shadow overlays take. Drawn here rather
 * than baked into a picture, so it follows the theme.
 */
function ProductFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "bg-background w-full min-w-0 overflow-hidden rounded-t-xl shadow-lg dark:ring-1 dark:ring-white/10",
        className,
      )}
      data-slot="product-frame"
    >
      {children}
    </div>
  );
}

/**
 * The one line under every stage: "Example · what it is", and the example's action at its end
 * when the page has a demo. It's the only place a page says "Example".
 */
async function MarketingCaption({
  action,
  className,
  what,
}: {
  action?: ReactNode;
  className?: string;
  what: string;
}) {
  const t = await getExtracted("marketing");

  return (
    <div
      className={cn(
        "flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2",
        className,
      )}
    >
      <p className="text-muted-foreground text-reading">
        {t({
          description:
            "Under a picture of the app on a public page: says the picture is an example, then what it shows, such as “Example · Physics”.",
          message: "Example · {what}",
          values: { what },
        })}
      </p>
      {action}
    </div>
  );
}

/** The example's action at the end of the caption: a soft button, quieter than the goal box's. */
export const CAPTION_ACTION_CLASS = cn(
  buttonVariants({ size: "lg", variant: "secondary" }),
  "keep-touch-size",
);

/**
 * A real screen of the product on the page's stage, and the line under it. `caption` says what
 * the example is ("Physics"); `action` is the example's demo at the caption's end, where one exists.
 */
export type MarketingScene = {
  action?: ReactNode;
  art: ReactNode;
  caption?: string;
  inset?: "thin" | "wide";
};

/** A stage and its caption: the one way a page shows the product. */
export function SceneBlock({
  className,
  scene,
  slug,
  stageClassName,
}: {
  className?: string;
  scene: MarketingScene;
  slug: MarketingSlug;
  stageClassName?: string;
}) {
  return (
    <figure className={cn("min-w-0", className)}>
      <MarketingStage className={stageClassName} inset={scene.inset} slug={slug}>
        {scene.art}
      </MarketingStage>
      {scene.caption && (
        <figcaption className="mt-3">
          <MarketingCaption action={scene.action} what={scene.caption} />
        </figcaption>
      )}
    </figure>
  );
}

/** How tall a hero's stage is: what's left of a phone's first screen once name, title, caption and goal box fit. */
export const HERO_STAGE_CLASS =
  "h-[clamp(14rem,calc(100svh-30rem),25rem)] sm:h-[28rem] lg:h-[34rem] xl:h-[36rem]";

/** A hero with chips under its stage gives a phone's first screen the chips' row back. */
export const HERO_SWITCH_STAGE_CLASS =
  "h-[clamp(12rem,calc(100svh-36rem),25rem)] sm:h-[28rem] lg:h-[34rem] xl:h-[36rem]";

/** A real screen on a stage: which capture, and what it shows for a screen reader. */
export type StageScreen = { alt: string; screen: string };

const PHONE_SIZES = {
  one: "(min-width: 64rem) 28rem, (min-width: 40rem) 24rem, 90vw",
  several: "(min-width: 64rem) 22rem, (min-width: 40rem) 24rem, 90vw",
} as const;

/** A screen shorter than this, against its width, sits on the stage as a whole card. */
const SHORT_SCREEN = 1.5;

/**
 * Phone screens on a stage, anchored to its top. A phone shows the first; a laptop shows them side
 * by side, or one larger, so the stage is filled with the product rather than its color. A tall
 * screen runs off the stage's bottom edge; a short one shows whole, as a card in the stage's middle.
 */
export async function PhoneScreens({
  priority = false,
  screens,
}: {
  priority?: boolean;
  screens: readonly StageScreen[];
}) {
  const locale = await getAppLocale();
  const several = screens.length > 1;

  const isShort = (screen: string) => {
    const still = getStill({ crop: "hero", locale, screen })?.light;
    return still ? still.height / still.width < SHORT_SCREEN : false;
  };

  const allShort = screens.every((item) => isShort(item.screen));

  // A short card is centered on the stage with even room, instead of over an empty band.
  return (
    <div
      className={cn(
        "flex w-full min-w-0 justify-center gap-5 lg:gap-6",
        allShort ? "items-center pb-6 sm:pb-10" : "items-start",
      )}
    >
      {screens.map((item, index) => (
        <ProductFrame
          className={cn(
            several ? "max-w-[24rem] lg:max-w-88 lg:flex-1" : "max-w-[24rem] lg:max-w-md",
            isShort(item.screen) && "rounded-b-xl",
            index > 0 && "max-lg:hidden",
          )}
          key={item.screen}
        >
          <MarketingStill
            alt={item.alt}
            priority={priority && index === 0}
            screen={item.screen}
            sizes={several ? PHONE_SIZES.several : PHONE_SIZES.one}
          />
        </ProductFrame>
      ))}
    </div>
  );
}
