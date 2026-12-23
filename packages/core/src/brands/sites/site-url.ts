import "server-only";

/** A page of a company's own zoonk.app site, in whichever deployment this app talks to. */
export function siteUrl({ path, slug }: { path: string; slug: string }): string {
  const deployed = new URL(process.env.SITES_APP_URL ?? "https://sites.zoonk.app");

  if (deployed.hostname.endsWith(".zoonk.app")) {
    return new URL(path, `https://${slug}.zoonk.app`).toString();
  }

  const url = new URL(path, deployed);

  if (deployed.hostname.endsWith("localhost")) {
    url.hostname = `${slug}.localhost`;
  } else {
    url.searchParams.set("site", slug);
  }

  return url.toString();
}
