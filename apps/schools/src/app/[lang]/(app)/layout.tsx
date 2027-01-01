import { KeepTheDay } from "@/components/app/keep-the-day";
import { NewDay } from "@/components/app/new-day";
import { SchoolFrame } from "@/components/app/school-frame";
import { SchoolProviders } from "@/components/app/school-providers";
import { SchoolToaster } from "@/components/app/school-toaster";
import { AppMessages } from "@/i18n/app-messages/app-messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import "@/app/utilities.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** One frame, so the sidebar and bars stay mounted and each page's prefetch carries just its own content. */
export default async function AppLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getAppLocale();

  return (
    <AppMessages locale={locale}>
      <SchoolToaster />
      <KeepTheDay offlinePath={getPathname({ href: "/offline", locale })} />
      <NewDay />
      <SchoolProviders>
        <SchoolFrame>{children}</SchoolFrame>
      </SchoolProviders>
    </AppMessages>
  );
}
