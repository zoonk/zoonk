"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { MenuIcon, ShoppingBagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { BrandScreen, CompanyName } from "./brand-frame";
import { photo } from "./product-drawing";
import { type StandIn } from "./stand-ins";

/** One page of the company's own website, under the address a browser shows. */
function OwnSite({
  address,
  children,
  company,
  end,
}: {
  address: string;
  children: ReactNode;
  company: StandIn;
  end: ReactNode;
}) {
  return (
    <BrandScreen company={company}>
      <div className="flex h-12 shrink-0 items-center justify-center bg-neutral-200 font-[system-ui] text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
        <span className="rounded-full bg-white px-5 py-1.5 text-sm dark:bg-neutral-950">
          {address}
        </span>
      </div>
      <header className="flex h-14 shrink-0 items-center justify-between px-4">
        <CompanyName company={company} />
        {end}
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-4 px-4 pt-3">{children}</main>
    </BrandScreen>
  );
}

/** The lesson in the frame its code makes. */
function LessonInside({ height, screen }: { height: number; screen: string }) {
  return (
    // oxlint-disable-next-line react/iframe-missing-sandbox -- One of the studio's own pages.
    <iframe
      className="w-full shrink-0"
      src={`/${useAppLocale()}/demo/${screen}`}
      style={{ height }}
      title={screen}
    />
  );
}

/** A help article, where somebody is stuck. */
export function HelpPage() {
  const t = useExtracted("brandDemo");

  return (
    <OwnSite
      address={t({
        description: "A made-up web address of a company's site. Keep it as it is.",
        message: "yourbookingapp.com",
      })}
      company="booking"
      end={<MenuIcon aria-hidden="true" className="size-5" />}
    >
      <h1 className="text-title">{t("Clients who don’t show up")}</h1>
      <p className="text-base">{t("Most of them just forgot. Remind them the day before.")}</p>
      <LessonInside height={450} screen="brand-reminders-inside" />
      <span className="soft-link self-start text-base font-medium">{t("Ask for a deposit")}</span>
    </OwnSite>
  );
}

/** What's for sale, and a reason to want it. */
export function ShopPage() {
  const t = useExtracted("brandDemo");
  const { url } = photo("coffee-bag");

  return (
    <OwnSite
      address={t({
        description: "A made-up web address of a company's site. Keep it as it is.",
        message: "yourroastery.com",
      })}
      company="roastery"
      end={<ShoppingBagIcon aria-hidden="true" className="size-5" />}
    >
      <div className="flex items-center gap-4 pb-2">
        {/* oxlint-disable-next-line next/no-img-element -- One of the studio's own files. */}
        <img alt="" className="size-20 rounded-lg object-cover" src={url} />
        <div className="flex flex-col items-start gap-2">
          <h1 className="text-section">{t("This week’s beans")}</h1>
          <span className={buttonVariants({ size: "default", variant: "outline" })}>
            {t({
              description: "A button on a made-up coffee roaster's own shop.",
              message: "Add to cart",
            })}
          </span>
        </div>
      </div>
      <LessonInside height={520} screen="brand-sour-cup-inside" />
    </OwnSite>
  );
}
