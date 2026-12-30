"use client";

import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { useEscapeClick } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { goBackOnClick } from "./app-history";
import { NO_WAY_BACK, type NoWayBack } from "./learn-shell";
import { usePageNames } from "./use-page-names";

/** `PageTopBar`'s height: a title above this line is under the bar. */
const BAR_HEIGHT_PX = 65;

/** The page's title: the nearest `h1` around the bar, however many wrappers (`contents`) it sits in. */
function findPageTitle(bar: HTMLElement | null) {
  for (let node = bar?.parentElement; node; node = node.parentElement) {
    const heading = node.querySelector("h1");

    if (heading) {
      return heading;
    }
  }

  return null;
}

function useTitleScrolledAway(bar: React.RefObject<HTMLElement | null>) {
  const [away, setAway] = useState(false);

  useEffect(() => {
    const heading = findPageTitle(bar.current);

    if (!heading) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) =>
        setAway(
          Boolean(entry && !entry.isIntersecting && entry.boundingClientRect.top < BAR_HEIGHT_PX),
        ),
      { rootMargin: `-${BAR_HEIGHT_PX}px 0px 0px 0px` },
    );

    observer.observe(heading);
    return () => observer.disconnect();
  }, [bar]);

  return away;
}

/** The name of the page at `href`, when it's one the app gives a name of its own. */
function usePageName(href: string): string | undefined {
  const t = useExtracted();
  const routes = useLearnRoutes();
  const { learn, practice, stages } = usePageNames();

  switch (href) {
    case routes.learn:
      return learn;
    case routes.practice:
      return practice;
    case routes.stages:
      return stages;
    case routes.buddy:
      return t("Buddy");
    default:
      return undefined;
  }
}

/** Whose sidebar lists the page, which the sidebar then leads to from `lg`. */
type ListedBy = "beside" | "learner";

/** The link's and the bar's classes for where nothing would be left for the way back to do. */
function noWayBack(cases: (NoWayBack | false | undefined)[]) {
  const shown = cases.filter((key): key is NoWayBack => Boolean(key));

  return {
    back: cn(shown.map((key) => NO_WAY_BACK[key].back)),
    bare: cn(shown.map((key) => NO_WAY_BACK[key].bare)),
  };
}

/** `label` names the page at `href`; a tab's page needs none. */
function LearnBackLink({
  className,
  href,
  label,
}: {
  className?: string;
  href: string;
  label?: string;
}) {
  const t = useExtracted();
  const ref = useEscapeClick<HTMLAnchorElement>();
  const pageName = usePageName(href);
  const { learn } = usePageNames();
  const routes = useLearnRoutes();
  const ownName = label || pageName;
  const name = ownName ?? learn;
  const destination = ownName ? href : routes.learn;

  return (
    <BackLink
      aria-label={t("Back to {page}", { page: name })}
      render={
        <LearnLink className={className} href={destination} onClick={goBackOnClick} ref={ref} />
      }
    >
      {name}
    </BackLink>
  );
}

/**
 * The way back names the page it leads to, never the page the learner happened to come from. A
 * `root` page keeps that link until the learner has a sidebar. A phone's tabs only
 * represent part of the sidebar.
 */
export function LearnPageBar({
  back,
  children,
  heading,
  listed,
  root = false,
  title,
  under,
}: {
  back: { href: string; label?: string };
  /**
   * The page's own actions. They sit in the bar only where it keeps its way back, so a bar never
   * stays over the title for them alone; where the way back isn't drawn the page draws them at its
   * title's end (`LearnTitleEnd`).
   */
  children?: React.ReactNode;
  /** The page's own title, for a page whose content starts right under its bar. */
  heading?: React.ReactNode;
  listed?: ListedBy;
  root?: boolean | "tab";
  title?: string;
  /** A row that stays with the bar, such as filters over a long list. */
  under?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleAway = useTitleScrolledAway(ref);
  const hidden = noWayBack([listed, root === "tab" ? "tabs" : root && "learner"]);
  const isNamed = Boolean(heading) || Boolean(title && titleAway);

  return (
    <PageTopBar
      // Text set large sends the actions to a line of their own rather than squeeze the title away.
      className={cn(hidden.bare, heading && "[--bar-start-min:6.5rem]")}
      // `data-title-away` (`group-data-title-away/page-bar`) lets an action give way to the page's
      // name on a phone, as a visitor's links (hidden) do.
      actions={
        children && (
          <div
            className={cn("group/page-bar contents", hidden.back)}
            data-title-away={(title && titleAway) || undefined}
            data-with-back=""
          >
            {children}
          </div>
        )
      }
      back={
        <>
          {/* With the page's name in the bar, the way back is its chevron; its words stay its name. The name takes the words' place, as close to the chevron as they sat (the link's end padding off, the row's gap pulled back to the link's own), and the link's `hit-area` keeps it 44px wide to tap. */}
          <LearnBackLink
            className={cn(
              hidden.back,
              isNamed && "*:data-[slot=back-link-label]:sr-only [&]:shrink-0 [&]:pe-0",
            )}
            href={back.href}
            label={back.label}
          />

          {heading && <div className="-ms-2 flex min-w-0 items-center gap-2.5">{heading}</div>}

          {title && titleAway && (
            <span
              aria-hidden="true"
              className="motion-safe:animate-in motion-safe:fade-in duration-base -ms-2 line-clamp-2 min-w-0 text-sm leading-tight font-semibold"
            >
              {title}
            </span>
          )}
        </>
      }
      ref={ref}
      under={under}
    />
  );
}

/**
 * A listed page's actions at its title's end, where its bar has no row for them. It takes no
 * height, so the title's row is the same with it and without it.
 */
export function LearnTitleEnd({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="hidden h-0 shrink-0 items-center gap-2 lg:in-data-signed-in:flex"
      data-slot="learn-title-end"
    >
      {children}
    </div>
  );
}

/**
 * The bar over a section's pages (settings, statistics, the catalog). `root` is the section's
 * first page, whose way back is Learn; `sectionTabs` is one of the pages its own tabs lead
 * between, which from `md` needs no way back to the first.
 */
export function LearnSectionBar({
  back,
  end,
  listed,
  root = false,
  sectionTabs = false,
}: {
  back: { href: string; label?: string };
  /**
   * An action that may turn out to be nothing, such as a guest's. It sits in the bar only where
   * the bar keeps its way back, so the bar's row never comes or goes with it; where the way back
   * isn't drawn the section draws it at its title's end.
   */
  end?: React.ReactNode;
  listed?: ListedBy;
  root?: boolean;
  sectionTabs?: boolean;
}) {
  const hidden = noWayBack([listed, root && "learner", sectionTabs && "sectionTabs"]);

  return (
    <PageTopBar
      actions={
        end && (
          <div className={cn("contents", hidden.back)} data-with-back="">
            {end}
          </div>
        )
      }
      back={<LearnBackLink className={hidden.back} href={back.href} label={back.label} />}
      className={hidden.bare}
    />
  );
}
