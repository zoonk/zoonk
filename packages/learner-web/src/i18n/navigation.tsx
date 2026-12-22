import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type Route } from "next";
import { Link, type LinkProps } from "./client-navigation";
import { navigation } from "./intl-navigation";
import { routing } from "./routing";

export { Link, useRouter } from "./client-navigation";

/**
 * What an app's routes start with before the language. One that serves many hosts from one tree
 * declares it (`interface AppRouteBase { path: "/host" }`); for the rest it's empty.
 *
 * @public
 */
// oxlint-disable-next-line typescript/consistent-type-definitions, typescript/no-empty-interface, typescript/no-empty-object-type -- An app adds `path` by declaration merging, which only an interface takes.
export interface AppRouteBase {}

type BasePath = AppRouteBase extends { path: infer Path extends string } ? Path : "";

type RootedRoute<Href extends string> = Href extends "/"
  ? `${BasePath}/${SupportedLocale}`
  : `${BasePath}/${SupportedLocale}${Href}`;

type UnrootedRoute<Href extends string> =
  Href extends `${BasePath}/${SupportedLocale}${infer Pathname}`
    ? Pathname extends ""
      ? "/"
      : Pathname
    : never;

// oxlint-disable-next-line typescript/no-redundant-type-constituents -- It's `never` only here, where no routes are generated.
type CheckedRoute<Href extends string> = Href & UnrootedRoute<Route<RootedRoute<Href>>>;

/**
 * Checks next-intl's unprefixed pathnames against the routes Next.js generates for the app that's
 * type-checked. This package has no routes of its own, so checked alone it takes any pathname.
 */
export type AppRoute<Href extends string> =
  string extends Route<RootedRoute<Href>> ? Href : CheckedRoute<Href>;

/** A legal document opens in the language of the page that asks the reader to agree. */
export function LegalLink(props: LinkProps<"/terms" | "/terms#fair-use" | "/privacy">) {
  const locale = useAppLocale();
  return <Link {...props} locale={locale === routing.defaultLocale ? locale : undefined} />;
}

export const { getPathname, permanentRedirect, redirect, usePathname } = navigation;
