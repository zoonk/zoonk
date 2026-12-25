import { SchoolProviders } from "@/components/app/school-providers";
import { SchoolToaster } from "@/components/app/school-toaster";
import { AppMessages } from "@/i18n/app-messages/app-messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import "@/app/utilities.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** Full-screen ways in, with nothing of anybody around them. */
export default async function EnterLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppMessages locale={await getAppLocale()}>
      <SchoolToaster />
      <SchoolProviders>{children}</SchoolProviders>
    </AppMessages>
  );
}
