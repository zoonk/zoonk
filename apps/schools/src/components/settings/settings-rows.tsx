"use client";

import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { ListGroup, ListRowContent, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { type PictureKind } from "../look/kind-stickers";
import { KindPicture } from "../look/picture";
import { groupSettings } from "./group-settings";
import { SettingLink } from "./setting-link";

function useSections() {
  const t = useExtracted();

  return {
    ai: { kind: "ai", label: t("AI") },
    data: {
      kind: "records",
      label: t({ description: "Records and history.", message: "Records" }),
    },
    grading: {
      kind: "grades",
      label: t({ description: "A school’s grading rules.", message: "Grades" }),
    },
    messages: { kind: "message", label: t("Families") },
    roles: { kind: "loginCard", label: t("Who sees what") },
    school: {
      kind: "school",
      label: t({
        description: "Settings for a school’s name, crest and tools.",
        message: "School",
      }),
    },
    students: { kind: "loginCode", label: t("Students") },
    year: {
      kind: "plan",
      label: t({ description: "The months a school teaches in.", message: "School year" }),
    },
  } satisfies Record<string, { kind: PictureKind; label: string }>;
}

export function SettingsRows({
  areas,
  contract,
  town,
}: {
  areas: SchoolAreas;
  contract: React.ReactNode;
  town: React.ReactNode;
}) {
  const sections = useSections();
  const groups = groupSettings(areas);

  return (
    <ListGroup>
      {groups.map((group, index) => {
        const [setting] = group;

        if (setting === "contract") {
          return contract;
        }

        const { kind, label } = sections[setting === "history" ? "data" : setting];

        return (
          <SettingLink
            isFirst={index === 0}
            key={setting}
            setting={setting}
            inside={setting === "school" ? [...group, "town"] : group}
          >
            <KindPicture kind={kind} className="size-8 self-center" />
            <ListRowContent>
              <ListRowTitle>{label}</ListRowTitle>
            </ListRowContent>
          </SettingLink>
        );
      })}
      {town}
    </ListGroup>
  );
}
