import { RequiredPage, getRequiredMetadata } from "@/components/pages/required-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getRequiredMetadata();

export default function Page() {
  return <RequiredPage currency={DEFAULT_CURRENCY} />;
}
