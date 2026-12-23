import { SchoolFrame } from "@/components/app/school-frame";
import { SchoolProviders } from "@/components/app/school-providers";
import { AppMessages } from "@/i18n/app-messages/app-messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Toaster } from "@zoonk/ui/components/toast";
import { type Metadata } from "next";
import "@/app/utilities.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** One frame, so the sidebar and bars stay mounted and each page's prefetch carries just its own content. */
export default async function AppLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppMessages locale={await getAppLocale()}>
      <Toaster />
      <SchoolProviders>
        <SchoolFrame>{children}</SchoolFrame>
      </SchoolProviders>
    </AppMessages>
  );
}
