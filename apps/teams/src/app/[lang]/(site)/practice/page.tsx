import { PracticePage, getPracticeMetadata } from "@/components/pages/practice-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getPracticeMetadata();

export default function Page() {
  return <PracticePage currency={DEFAULT_CURRENCY} />;
}
