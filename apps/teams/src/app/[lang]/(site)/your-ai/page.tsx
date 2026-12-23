import { YourAiPage, getYourAiMetadata } from "@/components/pages/your-ai-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getYourAiMetadata();

export default function Page() {
  return <YourAiPage currency={DEFAULT_CURRENCY} />;
}
