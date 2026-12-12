import {
  SolutionsIndexPage,
  getSolutionsIndexMetadata,
} from "@/components/marketing/marketing-index";

export const ensureStatic = "navigation";

export const generateMetadata = () => getSolutionsIndexMetadata();

export default function Solutions() {
  return <SolutionsIndexPage />;
}
