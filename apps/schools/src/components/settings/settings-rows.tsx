"use client";

import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { groupSettings } from "./group-settings";
import { SettingLink } from "./setting-link";
import { useSettingWords } from "./use-settings-pages";

export function SettingsRows({
  areas,
  contract,
  schoolName,
  town,
}: {
  areas: SchoolAreas;
  /** The plan's row, read on the server. */
  contract: React.ReactNode;
  schoolName: string;
  /** The row of the town the school is in, after the school's own. */
  town: React.ReactNode;
}) {
  const words = useSettingWords(schoolName);
  const groups = groupSettings(areas);
  const first = groups[0]?.[0];

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group, index) => (
        <ListGroup key={group[0]}>
          {group.map((setting) => {
            if (setting === "contract") {
              return contract;
            }

            const { icon: Icon, label } = words[setting];

            return (
              <SettingLink isFirst={setting === first} key={setting} setting={setting}>
                <ListRowIcon>
                  <Icon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{label}</ListRowTitle>
                </ListRowContent>
              </SettingLink>
            );
          })}
          {index === 0 && town}
        </ListGroup>
      ))}
    </div>
  );
}
