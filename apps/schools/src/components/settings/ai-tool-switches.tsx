"use client";

import { nameGrades } from "@/lib/name-grades";
import { type AiSettings as Settings } from "@zoonk/core/schools/ai/ai-settings";
import { readName } from "@zoonk/core/schools/places/read-name";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  EyeIcon,
  FileTextIcon,
  LanguagesIcon,
  MessageSquareTextIcon,
  MicIcon,
  PenLineIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TellFamilies } from "./tell-families";

type Tool = keyof Settings["tools"];

/** Where a student's own tools don't work, since the grades above decide for them too. */
function useOffIn({ languages, stages }: Settings): string | null {
  const t = useExtracted();
  const language = useAppLocale();
  const grades = stages.flatMap((stage) => stage.grades);
  const off = grades.filter(({ help }) => help === "off");

  if (off.length === 0) {
    return null;
  }

  if (off.length === grades.length) {
    return t({
      description: "A tool for students does nothing yet: their school let no grade use AI.",
      message: "Off in every grade.",
    });
  }

  const names = nameGrades({
    every: grades.map(({ key, name }) => ({ key, name: readName({ language, languages, name }) })),
    grades: off.map(({ key }) => key),
    locale: language,
  });

  return off.every(({ most }) => most === "off")
    ? t({
        description: "{grades} is a run of grades, such as Grade 1 – Grade 5.",
        message: "Off in {grades}, by law.",
        values: { grades: names },
      })
    : t({
        description: "{grades} is a run of grades, such as Grade 1 – Grade 5.",
        message: "Off in {grades}.",
        values: { grades: names },
      });
}

type ToolRow = { description?: string; icon: React.ReactNode; label: string; tool: Tool };

/** What AI does for students, where their grade may use it, and what it does for their teachers. */
export function AiToolSwitches({
  onSave,
  settings,
}: {
  onSave: (change: { isOn: boolean; tool: Tool }) => void;
  settings: Settings;
}) {
  const t = useExtracted();
  const [isTelling, setIsTelling] = useState(false);
  const offIn = useOffIn(settings);

  const tested = t({
    description: "Under the switch that lets AI listen to students read. It's true of our tests.",
    message: "Being tested. We’ve tried it on adults’ voices, not on children’s.",
  });

  const ofStudents: ToolRow[] = [
    {
      description: offIn ?? undefined,
      icon: <EyeIcon />,
      label: t("Reads handwriting"),
      tool: "handwriting",
    },
    {
      description: [offIn, tested].filter(Boolean).join(" "),
      icon: <MicIcon />,
      label: t("Listens to students read aloud"),
      tool: "readAloud",
    },
  ];

  const ofTeachers: ToolRow[] = [
    { icon: <FileTextIcon />, label: t("Drafts plans and tests"), tool: "plansAndTests" },
    { icon: <MessageSquareTextIcon />, label: t("Drafts report comments"), tool: "comments" },
    { icon: <PenLineIcon />, label: t("Reads students’ writing first"), tool: "writing" },
    { icon: <LanguagesIcon />, label: t("Translates messages with families"), tool: "messages" },
  ];

  return (
    <>
      {[
        { rows: ofStudents, title: t("For students") },
        { rows: ofTeachers, title: t("For teachers") },
      ].map(({ rows, title }) => (
        <PageSection key={title}>
          <PageSectionTitle>{title}</PageSectionTitle>
          <ListGroup>
            {rows.map(({ description, icon, label, tool }) => (
              <SwitchSettingRow
                checked={settings.tools[tool]}
                description={description}
                key={tool}
                label={label}
                leading={icon}
                onCheckedChange={(isOn) =>
                  isOn && tool === "readAloud" ? setIsTelling(true) : onSave({ isOn, tool })
                }
              />
            ))}
          </ListGroup>
        </PageSection>
      ))}
      <TellFamilies
        onOpenChange={setIsTelling}
        onTurnOn={() => onSave({ isOn: true, tool: "readAloud" })}
        open={isTelling}
      />
    </>
  );
}
