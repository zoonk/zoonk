import {
  SolutionsIndexPage,
  getSolutionsIndexMetadata,
} from "@/components/marketing/solutions-index";

export const ensureStatic = "navigation";

export const generateMetadata = () => getSolutionsIndexMetadata();

export default function Solutions() {
  return <SolutionsIndexPage />;
}
