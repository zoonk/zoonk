"use client";

import { nameGrades } from "@/lib/name-grades";
import { type AiSettings as Settings } from "@zoonk/core/schools/ai/ai-settings";
import { readName } from "@zoonk/core/schools/places/read-name";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionFooter, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  ChartColumnIcon,
  EyeIcon,
  FileTextIcon,
  LanguagesIcon,
  MessageSquareTextIcon,
  MicIcon,
  PenLineIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { TellFamilies } from "./tell-families";

type Tool = keyof Settings["tools"];

/**
 * Where a student's own tools can't work, said once for all of them. The cards show what the school chose, so
 * this is only for what they don't: that it's the law, or that nothing is on yet.
 */
function useOffIn({ languages, stages }: Settings): string | null {
  const t = useExtracted();
  const language = useAppLocale();
  const grades = stages.flatMap((stage) => stage.grades);
  const forbidden = grades.filter(({ most }) => most === "off");

  if (grades.every(({ help }) => help === "off")) {
    return t({
      description: "Tools for students do nothing yet: their school let no grade use AI.",
      message: "Off in every grade.",
    });
  }

  const names = nameGrades({
    every: grades.map(({ key, name }) => ({ key, name: readName({ language, languages, name }) })),
    grades: forbidden.map(({ key }) => key),
    locale: language,
  });

  return forbidden.length > 0
    ? t({
        description: "{grades} is a run of grades, such as Grade 1 – Grade 5.",
        message: "Off in {grades}, by law.",
        values: { grades: names },
      })
    : null;
}

/** Where a device listens less than everywhere. Nothing where the switch alone says it all. */
function useHeardWhere({ languages, stages }: Settings): string | null {
  const t = useExtracted();
  const language = useAppLocale();
  const grades = stages.flatMap((stage) => stage.grades);

  const nameThose = (most: "off" | "with-teacher") =>
    nameGrades({
      every: grades.map(({ key, name }) => ({
        key,
        name: readName({ language, languages, name }),
      })),
      grades: grades.filter(({ listens }) => listens === most).map(({ key }) => key),
      locale: language,
    });

  if (grades.every(({ listens }) => listens === "off")) {
    return t({
      description: "No device listens to these students, and the school can't change it.",
      message: "Off in every grade.",
    });
  }

  return grades.some(({ listens }) => listens === "with-teacher")
    ? t({
        description:
          "{grades} is a run of grades, such as Grade 1 – Grade 5: a device listens to them only while their teacher has the class open.",
        message: "In {grades}, only with the teacher, by law.",
        values: { grades: nameThose("with-teacher") },
      })
    : null;
}

type ToolRow = { description?: string; icon: React.ReactNode; label: string; tool: Tool };

/** What AI does for students, where their grade may use it, and what it does for their teachers. */
export function AiToolSwitches({
  onSave,
  schoolId,
  settings,
}: {
  onSave: (change: { isOn: boolean; tool: Tool }) => void;
  schoolId: string;
  settings: Settings;
}) {
  const t = useExtracted();
  const heardWhere = useHeardWhere(settings);
  const offIn = useOffIn(settings);

  const ofStudents: ToolRow[] = [
    { icon: <EyeIcon />, label: t("Reads handwriting"), tool: "handwriting" },
  ];

  const ofVoices: ToolRow[] = [
    {
      description: t({
        description: "Under the switch that lets a device listen to students speak.",
        message:
          "We keep no recording. When it’s off, students still speak, and check themselves by ear.",
      }),
      icon: <MicIcon />,
      label: t("Listen to students read and speak"),
      tool: "readAloud",
    },
  ];

  const ofTeachers: ToolRow[] = [
    { icon: <FileTextIcon />, label: t("Drafts plans and tests"), tool: "plansAndTests" },
    { icon: <MessageSquareTextIcon />, label: t("Drafts report comments"), tool: "comments" },
    {
      description: t({
        description: "Under the switch that lets AI read students' writing before their teacher.",
        message: "Points at passages and suggests what to say. The teacher grades.",
      }),
      icon: <PenLineIcon />,
      label: t("Reads students’ writing first"),
      tool: "writing",
    },
    {
      icon: <ChartColumnIcon />,
      label: t({
        description:
          "A school's settings: whether AI reads what somebody asks about its numbers, such as attendance.",
        message: "Reads questions about the school",
      }),
      tool: "questions",
    },
  ];

  const ofFamilies: ToolRow[] = settings.hasFamilies
    ? [{ icon: <LanguagesIcon />, label: t("Translates messages with families"), tool: "messages" }]
    : [];

  const groups = (
    settings.hasLessons
      ? [
          { note: heardWhere, rows: ofVoices, title: t("Speaking and reading aloud") },
          { note: offIn, rows: ofStudents, title: t("For students") },
          { note: null, rows: [...ofTeachers, ...ofFamilies], title: t("For teachers") },
        ]
      : [{ note: null, rows: ofFamilies, title: t("For teachers") }]
  ).filter(({ rows }) => rows.length > 0);

  return (
    <>
      {groups.map(({ note, rows, title }) => (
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
                onCheckedChange={(isOn) => onSave({ isOn, tool })}
              />
            ))}
            {rows === ofVoices && settings.hasFamilies && settings.tools.readAloud && (
              <TellFamilies
                maySend={settings.mayTellFamilies}
                schoolId={schoolId}
                toldAt={settings.toldAboutReading}
              />
            )}
          </ListGroup>
          {note && <PageSectionFooter>{note}</PageSectionFooter>}
        </PageSection>
      ))}
    </>
  );
}
