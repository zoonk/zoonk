import { SchoolProviders } from "@/components/app/school-providers";
import { SchoolToaster } from "@/components/app/school-toaster";
import { AppMessages } from "@/i18n/app-messages/app-messages";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import "@/app/utilities.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** Around what fills the screen: a lesson and practice. */
export default async function TaskLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppMessages locale={await getAppLocale()}>
      <SchoolToaster />
      <SchoolProviders>
        <LearnerClock>{children}</LearnerClock>
      </SchoolProviders>
    </AppMessages>
  );
}
