import { SettingsList } from "@/components/settings/settings-list";
import { ListDetailSplit } from "@zoonk/learner-web/components/list-detail-split";

export default function SettingsLayout({ children }: LayoutProps<"/[lang]/c/[company]/settings">) {
  return (
    <ListDetailSplit isNames list={<SettingsList />}>
      {children}
    </ListDetailSplit>
  );
}
