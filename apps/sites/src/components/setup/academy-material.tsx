import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getExtracted } from "next-intl/server";
import { SetupScreen } from "./setup-screen";

/** What else we should read before the academy is written. The website alone is enough. */
export async function AcademyMaterial({ site }: { site: LiveSite }) {
  const t = await getExtracted();

  return (
    <SetupScreen
      line={site.website}
      step="sources"
      title={t({
        description:
          "Title over a company's websites, files and guides that we read before writing its courses.",
        message: "What else should we read?",
      })}
    />
  );
}
