import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type Route } from "next";
import { Link, type LinkProps } from "./client-navigation";
import { navigation } from "./intl-navigation";
import { routing } from "./routing";

export { Link, useRouter } from "./client-navigation";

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

/** A legal document opens in the language of the page that asks the reader to agree. */
export function LegalLink(props: LinkProps<"/terms" | "/terms#fair-use" | "/privacy">) {
  const locale = useAppLocale();
  return <Link {...props} locale={locale === routing.defaultLocale ? locale : undefined} />;
}

export const { getPathname, permanentRedirect, redirect, usePathname } = navigation;
