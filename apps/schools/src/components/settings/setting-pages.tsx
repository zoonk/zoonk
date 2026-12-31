"use client";
import {
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useSettingWords } from "./use-settings-pages";

export function SettingPageLink({ setting }: { setting: "history" | "tools" | "notes" | "talk" }) {
  const { icon: Icon, label } = useSettingWords("")[setting];

  return (
    <ListRowLink href={`/settings/${setting}`}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}
