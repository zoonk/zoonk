import { TeamsProviders } from "@/components/app/teams-providers";
import { AppMessages } from "@/i18n/app-messages/app-messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Toaster } from "@zoonk/ui/components/toast";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import "@/app/utilities.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

export default async function AppLayout({ children }: LayoutProps<"/[lang]">) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <AppMessages locale={locale}>
      <Toaster
        closeLabel={t("Close")}
        label={t({
          description:
            "What a screen reader calls the place on every page where short messages show, such as “Saved.”",
          message: "Notifications",
        })}
      />
      <TeamsProviders>{children}</TeamsProviders>
    </AppMessages>
  );
}
