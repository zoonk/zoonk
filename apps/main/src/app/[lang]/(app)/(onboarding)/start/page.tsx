import { getLanguageAlternates } from "@/lib/metadata/localized-url";
import { getStartMetadata } from "@zoonk/learner-web/onboarding/start-page";
import { type Metadata } from "next";
import { lang } from "next/root-params";

export { StartPage as default } from "@zoonk/learner-web/onboarding/start-page";

export async function generateMetadata(): Promise<Metadata> {
  const [metadata, language] = await Promise.all([getStartMetadata(), lang()]);
  return { ...metadata, alternates: getLanguageAlternates({ href: "/start", language }) };
}
