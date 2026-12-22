import { host, lang } from "next/root-params";

export default async function SitePage() {
  const [site, locale] = await Promise.all([host(), lang()]);

  return (
    <main>
      <h1 data-host={site} data-lang={locale}>
        {decodeURIComponent(site)}
      </h1>
    </main>
  );
}
