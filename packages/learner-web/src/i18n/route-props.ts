/** What a page gets, as Next.js' `PageProps` says it for an app's own routes. `Param` names those in its path besides the language. */
export type RouteProps<Param extends string = never> = {
  params: Promise<Record<Param | "lang", string>>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
