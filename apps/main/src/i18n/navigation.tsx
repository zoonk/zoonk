import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type SupportedLocale, getFormattingLocale } from "@zoonk/utils/locale";
import { type Route } from "next";
import { createNavigation } from "next-intl/navigation";
import { type ComponentProps, type ReactNode } from "react";
import { routing } from "./routing";

type RootedRoute<Href extends string> = Href extends "/"
  ? `/${SupportedLocale}`
  : `/${SupportedLocale}${Href}`;

type UnrootedRoute<Href extends string> = Href extends `/${SupportedLocale}${infer Pathname}`
  ? Pathname extends ""
    ? "/"
    : Pathname
  : never;

/** Checks next-intl's unprefixed pathnames against Next.js's generated routes, which start with `[lang]`. */
export type AppRoute<Href extends string> = Href & UnrootedRoute<Route<RootedRoute<Href>>>;

// next-intl reads the formatting locale; URLs and language picks use the public locale.
// Only rememberLocale saves language choices, so navigation must not save es-MX in the cookie.
const navigation = createNavigation({
  ...routing,
  defaultLocale: getFormattingLocale(routing.defaultLocale),
  localeCookie: false,
  localePrefix: {
    mode: "as-needed",
    prefixes: Object.fromEntries(
      routing.locales.map((locale) => [getFormattingLocale(locale), `/${locale}` as const]),
    ),
  },
  locales: routing.locales.map(getFormattingLocale),
});

type LinkProps<Href extends string> = Omit<ComponentProps<typeof navigation.Link>, "href"> & {
  href: AppRoute<Href>;
};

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
  return <IntlLink {...props} prefetch={prefetch} />;
}

/** A legal document opens in the language of the page that asks the reader to agree. */
export function LegalLink(props: LinkProps<"/terms" | "/terms#fair-use" | "/privacy">) {
  const locale = useAppLocale();
  return <Link {...props} locale={locale === routing.defaultLocale ? locale : undefined} />;
}

export const { getPathname, permanentRedirect, redirect, usePathname } = navigation;

export function useRouter(): TypedNavigationRouter {
  return navigation.useRouter() as TypedNavigationRouter;
}
