import { TeamsProviders } from "@/components/app/teams-providers";
import { AppMessages } from "@/i18n/app-messages/app-messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Toaster } from "@zoonk/ui/components/toast";
import { type Metadata } from "next";
import "@/app/utilities.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** Around everything somebody signs in for. A company's pages add its frame; a full-screen task doesn't. */
export default async function AppLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppMessages locale={await getAppLocale()}>
      <Toaster />
      <TeamsProviders>{children}</TeamsProviders>
    </AppMessages>
  );
}
