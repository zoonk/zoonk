import { PrivacyPage, getPrivacyMetadata } from "@/components/pages/privacy-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getPrivacyMetadata();

export default function Page() {
  return <PrivacyPage currency={DEFAULT_CURRENCY} />;
}
