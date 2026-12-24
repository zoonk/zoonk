import { readyOrMissing } from "@/lib/dashboard-answer";
import { getAcademyMaterial } from "@zoonk/core/brands/pages/get-academy-material";
import { type BrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getExtracted } from "next-intl/server";
import { FinishLater } from "./finish-later";
import { MaterialList } from "./material-list";
import { SetupScreen } from "./setup-screen";

/** What else we should read before the academy is written. The website alone is enough. */
export async function AcademyMaterial({ company }: Pick<BrandDashboard, "company">) {
  const [t, material] = await Promise.all([
    getExtracted(),
    getAcademyMaterial().then(readyOrMissing),
  ]);

  return (
    <SetupScreen
      end={<FinishLater />}
      line={t({
        description:
          "Under “What else should we read?”: nothing more is needed, and what a company adds makes its courses better.",
        message: "Your website is enough. More makes better courses.",
      })}
      step="sources"
      title={t({
        description:
          "Title over a company's websites, files and guides that we read before writing its courses.",
        message: "What else should we read?",
      })}
      wide
    >
      <MaterialList company={company} material={material} />
    </SetupScreen>
  );
}
