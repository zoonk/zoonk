import { SettingsLayout } from "@zoonk/learner-web/settings/settings-layout";

export default function Layout({ children }: LayoutProps<"/[host]/[lang]">) {
  return <SettingsLayout>{children}</SettingsLayout>;
}
