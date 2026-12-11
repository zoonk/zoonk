import {
  SolutionsIndexPage,
  getSolutionsIndexMetadata,
} from "@/components/marketing/marketing-index";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";

export const ensureStatic = "navigation";

export const generateMetadata = () => getSolutionsIndexMetadata();

export default function Solutions() {
  return (
    <>
      <PageStyles file="[lang]/solutions/page.tsx" />
      <SolutionsIndexPage />
    </>
  );
}
