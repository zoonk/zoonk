"use client";

import {
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useSettingsPages } from "./use-settings-pages";

export function SettingsRows(props: Parameters<typeof useSettingsPages>[0]) {
  return useSettingsPages(props).map(({ href, icon: Icon, label }) => (
    <ListRowLink href={href} key={href}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  ));
}
