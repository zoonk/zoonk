import { SchoolProviders } from "@/components/app/school-providers";
import { SchoolToaster } from "@/components/app/school-toaster";
import { AppMessages } from "@/i18n/app-messages/app-messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import "@/app/utilities.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** Full-screen steps for one job, with nothing around them to leave by accident. */
export default async function SetupLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppMessages locale={await getAppLocale()}>
      <SchoolToaster />
      <SchoolProviders>{children}</SchoolProviders>
    </AppMessages>
  );
}
