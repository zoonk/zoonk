"use client";

import { type ComponentProps, type ReactNode, useMemo } from "react";
import { navigation } from "./intl-navigation";
import { type AppRoute } from "./navigation";
import { usePrefetchTurn } from "./prefetch-turn";

// Next schedules prefetches as links mount. Decide before the first render, even for links from server pages.
const SKIP_PREFETCH =
  typeof window !== "undefined" &&
  /GoogleOther|meta-webindexer|meta-externalagent|OAI-SearchBot|DuckAssistBot/iu.test(
    navigator.userAgent,
  );

export type LinkProps<Href extends string> = Omit<
  ComponentProps<typeof navigation.Link>,
  "href"
> & { href: AppRoute<Href> };

type NavigationRouter = ReturnType<typeof navigation.useRouter>;
type NavigateOptions = Parameters<NavigationRouter["push"]>[1];
type PrefetchOptions = Parameters<NavigationRouter["prefetch"]>[1];

type TypedNavigationRouter = Omit<NavigationRouter, "prefetch" | "push" | "replace"> & {
  prefetch: <const Href extends string>(href: AppRoute<Href>, options?: PrefetchOptions) => void;
  push: <const Href extends string>(href: AppRoute<Href>, options?: NavigateOptions) => void;
  replace: <const Href extends string>(href: AppRoute<Href>, options?: NavigateOptions) => void;
};

const IntlLink = navigation.Link;

/**
 * Prefetches the whole page, so a tap shows it at once. `prefetch="auto"` loads only the route's
 * shared shell, for a link among many; `prefetch={false}` is for a page that does something when
 * it's opened.
 */
export function Link<const Href extends string>({
  prefetch = true,
  ...props
}: LinkProps<Href>): ReactNode {
  const isMyTurn = usePrefetchTurn(props.href);
  const allowed = prefetch === true && !isMyTurn ? "auto" : prefetch;

  return <IntlLink {...props} prefetch={SKIP_PREFETCH ? false : allowed} />;
}

const skipPrefetch = () => null;

export function useRouter(): TypedNavigationRouter {
  const router = navigation.useRouter();

  return useMemo(
    () => (SKIP_PREFETCH ? { ...router, prefetch: skipPrefetch } : router),
    [router],
  ) as TypedNavigationRouter;
}
