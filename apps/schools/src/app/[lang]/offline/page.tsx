import { OfflineApp } from "@/components/app/offline-app";
import { SchoolProviders } from "@/components/app/school-providers";
import { SchoolToaster } from "@/components/app/school-toaster";
import { AppMessages } from "@/i18n/app-messages/app-messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import "@/app/utilities.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/**
 * What the app opens with no signal. A phone keeps this page and its files (`src/offline/keep-app.ts`), so
 * it says nothing about anyone: the day it shows comes from the phone.
 */
export default async function OfflinePage() {
  return (
    <AppMessages locale={await getAppLocale()}>
      <SchoolToaster />
      <SchoolProviders>
        <OfflineApp />
      </SchoolProviders>
    </AppMessages>
  );
}
