"use client";

import { ListRowIconLink } from "@zoonk/learn/_components/list-group";
import { useSettingsPages } from "./use-settings-pages";

export function SettingsRows(props: Parameters<typeof useSettingsPages>[0]) {
  return useSettingsPages(props).map(({ href, icon: Icon, label }) => (
    <ListRowIconLink href={href} icon={<Icon />} key={href} title={label} />
  ));
}
