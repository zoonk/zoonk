"use client";

import {
  type AiSettings as Settings,
  type changeAiSettings,
} from "@zoonk/core/schools/ai/ai-settings";
import { readName } from "@zoonk/core/schools/places/read-name";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionFooter, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import {
  BanIcon,
  EyeIcon,
  FileTextIcon,
  MessageSquareTextIcon,
  MicIcon,
  PenLineIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { type z } from "zod";
import { groupGrades } from "./ai-grade-groups";
import { changeAiAction } from "./safety-actions";
import { TellFamilies } from "./tell-families";

type Grade = Settings["stages"][number]["grades"][number];
type Help = Grade["help"];
type Tool = keyof Settings["tools"];
type Change = z.input<typeof changeAiSettings.input>["change"];

const HELPS: readonly Help[] = ["off", "with-teacher", "on"];

function useHelpNames(): Record<Help, string> {
  const t = useExtracted();

  return {
    off: t({ description: "[setting] AI helps no student of these grades.", message: "Off" }),
    on: t({
      description: "[setting] AI helps students of these grades at any time.",
      message: "On",
    }),
    "with-teacher": t({
      description: "AI helps a student only while a teacher has the class open.",
      message: "With the teacher",
    }),
  };
}

const CARD_CLASS =
  "bg-muted/50 flex min-h-28 flex-col justify-between gap-6 rounded-2xl p-4 text-start";

function CardWords({ help, name }: { help: Help; name: string }) {
  const helpNames = useHelpNames();

  return (
    <>
      <span className="text-muted-foreground text-sm">{name}</span>
      <span className="text-base font-semibold">{helpNames[help]}</span>
    </>
  );
}

/** Some grades of one card, or all of them, and how much help they get. */
function GradeSheet({
  grades,
  languages,
  onSave,
}: {
  grades: readonly Grade[];
  languages: string[];
  onSave: (change: { grades: string[]; help: Help }) => void;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const helpNames = useHelpNames();
  const [first] = grades;
  const [picked, setPicked] = useState(grades.map(({ key }) => key));
  const [help, setHelp] = useState<Help>(first?.help ?? "off");
  const allowed = HELPS.slice(0, HELPS.indexOf(first?.most ?? "off") + 1);

  return (
    <>
      <DrawerContent className="flex flex-col gap-6 pt-3">
        {grades.length > 1 && (
          <div aria-label={t("Grades")} className="flex flex-wrap gap-2" role="group">
            {grades.map(({ key, name }) => (
              <Toggle
                key={key}
                onPressedChange={(isOn) =>
                  setPicked(isOn ? [...picked, key] : picked.filter((one) => one !== key))
                }
                pressed={picked.includes(key)}
                size="lg"
                variant="outline"
              >
                {readName({ language, languages, name })}
              </Toggle>
            ))}
          </div>
        )}
        <ChoiceRows
          choices={allowed.map((value) => ({ label: helpNames[value], value }))}
          label={t("Students can ask for help in a lesson")}
          onChange={setHelp}
          value={help}
        />
      </DrawerContent>
      <DrawerFooter>
        <EnterButton
          className="w-full"
          disabled={picked.length === 0}
          onClick={() => onSave({ grades: picked, help })}
          size="lg"
        >
          {t("Save")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

function GradeCard({
  grades,
  languages,
  onSave,
}: {
  grades: readonly Grade[];
  languages: string[];
  onSave: (change: { grades: string[]; help: Help }) => void;
}) {
  const language = useAppLocale();
  const [open, setOpen] = useState(false);
  const [first, last] = [grades[0], grades.at(-1)];

  if (!first || !last) {
    return null;
  }

  const names = [first, last].map(({ name }) => readName({ language, languages, name }));
  const name = [...new Set(names)].join(" – ");
  const words = <CardWords help={first.help} name={name} />;

  // Where the country allows none there's nothing to choose.
  if (first.most === "off") {
    return <div className={CARD_CLASS}>{words}</div>;
  }

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerTrigger
        className={cn(
          CARD_CLASS,
          "hover:bg-muted focus-visible:ring-ring/50 press outline-none focus-visible:ring-[3px]",
          first.help !== "off" && "ring-foreground bg-muted ring-2 ring-inset",
        )}
      >
        {words}
      </DrawerTrigger>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{name}</DrawerTitle>
        </SheetHeader>
        <GradeSheet
          grades={grades}
          languages={languages}
          onSave={(change) => {
            setOpen(false);
            onSave(change);
          }}
        />
      </DrawerPopup>
    </Drawer>
  );
}

function applyChange(settings: Settings, change: Change): Settings {
  if ("tool" in change) {
    return { ...settings, tools: { ...settings.tools, [change.tool]: change.isOn } };
  }

  const { grades: changed, help } = change;

  return {
    ...settings,
    stages: settings.stages.map((stage) => ({
      ...stage,
      grades: stage.grades.map((grade) =>
        changed.includes(grade.key) ? { ...grade, help } : grade,
      ),
    })),
  };
}

/** Each line is a rule in the code with a test of its own (`never.test.ts` in core). */
function Never() {
  const t = useExtracted();

  const lines = [
    t({ description: "Something AI never does in any school.", message: "Gives a final grade" }),
    t({ description: "Something AI never does in any school.", message: "Labels a student" }),
    t({
      description: "Something AI never does in any school: no model is trained on it.",
      message: "Learns from students’ work",
    }),
    t({ description: "Something AI never does in any school.", message: "Reads faces or moods" }),
  ];

  return (
    <PageSection>
      <PageSectionTitle>{t("Never, in any school")}</PageSectionTitle>
      <ListGroup>
        {lines.map((line) => (
          <ListRow key={line}>
            <ListRowIcon>
              <BanIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{line}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** What AI may do, by grade and by tool, and what it never does. */
export function AiSettings({ schoolId, settings }: { schoolId: string; settings: Settings }) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [shown, showChange] = useOptimistic(settings, applyChange);
  const [, startSaving] = useTransition();
  const [isTelling, setIsTelling] = useState(false);

  const save = (change: Change) =>
    startSaving(async () => {
      showChange(change);
      const { data: isSaved } = await safeAsync(() => changeAiAction({ change, schoolId }));

      if (!isSaved) {
        failed();
      }
    });

  const tools: { icon: React.ReactNode; label: string; tool: Tool }[] = [
    { icon: <FileTextIcon />, label: t("Drafts plans and tests"), tool: "plansAndTests" },
    { icon: <MessageSquareTextIcon />, label: t("Drafts report comments"), tool: "comments" },
    { icon: <PenLineIcon />, label: t("Reads students’ writing first"), tool: "writing" },
    { icon: <EyeIcon />, label: t("Reads handwriting"), tool: "handwriting" },
    { icon: <MicIcon />, label: t("Listens to students read aloud"), tool: "readAloud" },
  ];

  return (
    <>
      <PageSection>
        <PageSectionTitle>{t("Students can ask for help in a lesson")}</PageSectionTitle>
        <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-[repeat(auto-fit,minmax(--spacing(36),1fr))]">
          {groupGrades(shown).map((grades) => (
            <GradeCard
              grades={grades}
              key={grades.map(({ key }) => key).join(":")}
              languages={shown.languages}
              onSave={save}
            />
          ))}
        </div>
        {shown.law && (
          <PageSectionFooter>
            <a href={shown.law} rel="noreferrer" target="_blank">
              {t({
                description:
                  "A link to the law that limits what AI may do with students of some grades.",
                message: "Your country’s rules set the most each grade can have",
              })}
            </a>
          </PageSectionFooter>
        )}
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("For teachers")}</PageSectionTitle>
        <ListGroup>
          {tools.map(({ icon, label, tool }) => (
            <SwitchSettingRow
              checked={shown.tools[tool]}
              key={tool}
              label={label}
              leading={icon}
              onCheckedChange={(isOn) =>
                isOn && tool === "readAloud" ? setIsTelling(true) : save({ isOn, tool })
              }
            />
          ))}
        </ListGroup>
        <TellFamilies
          onOpenChange={setIsTelling}
          onTurnOn={() => save({ isOn: true, tool: "readAloud" })}
          open={isTelling}
        />
      </PageSection>
      <Never />
    </>
  );
}
