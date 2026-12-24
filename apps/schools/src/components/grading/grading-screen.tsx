"use client";

import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@zoonk/ui/components/tabs";
import { ClipboardCheckIcon, FlagIcon, type LucideIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GradingGroup, type GradingScale } from "./grading-view";
import { HabitsOfWork } from "./habits-of-work";
import { AttendanceSheet, PassingSheet } from "./passing-sheets";
import { ScaleBar } from "./scale-bar";
import { ScaleSheet } from "./scale-sheet";
import { SkillReportsSwitch } from "./skill-reports";

type Sheet = "attendance" | "passing" | "scale";

/** What the school's place calls them. */
type GradingWords = Pick<Words, "attendance" | "council" | "marks" | "recovery">;

function RuleRow({
  icon: Icon,
  label,
  onOpen,
  value,
}: {
  icon: LucideIcon;
  label: string;
  /** Left out when this person, or a closed year, can't change it. */
  onOpen?: () => void;
  value?: string | null;
}) {
  const inside = (
    <>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
      {value && <ListRowTrailing className="font-sans">{value}</ListRowTrailing>}
    </>
  );

  return onOpen ? (
    <ListRowButton aria-haspopup="dialog" onClick={onOpen}>
      {inside}
    </ListRowButton>
  ) : (
    <ListRow className="items-center">{inside}</ListRow>
  );
}

function useToPassMark() {
  const t = useExtracted();
  const locale = useAppLocale();
  const format = useFormatNumber();

  function toPassMark(scale: GradingScale | null): string | null {
    if (scale?.kind === "levels") {
      const level = scale.levels.find(({ key }) => key === scale.pass);
      return level ? (level.label[locale] ?? Object.values(level.label)[0] ?? null) : null;
    }

    if (scale?.kind !== "number" || scale.pass === undefined) {
      return null;
    }

    return scale.better === "higher"
      ? t("{mark} or more", { mark: format(scale.pass) })
      : t("{mark} or less", { mark: format(scale.pass) });
  }

  return toPassMark;
}

function PassingRules({
  group,
  onOpen,
  words,
}: {
  group: GradingGroup;
  onOpen?: (sheet: Sheet) => void;
  words: GradingWords;
}) {
  const t = useExtracted();
  const format = useFormatNumber();
  const formatShare = useFormatShare();
  const toPassMark = useToPassMark();
  const { attendance, isBySkill, passing: rule, scale } = group;
  // Nothing adds up where each skill has its level, so no number holds anybody back.
  const passing = isBySkill ? null : rule;
  const open = (sheet: Sheet) => onOpen && (() => onOpen(sheet));

  const toAttendanceWords = (minimum: GradingGroup["attendance"]) => {
    if (!minimum) {
      return t("Nobody counts it");
    }

    const share = formatShare(minimum.share);

    return minimum.decides
      ? t("{share} or more", { share })
      : t("{share}, but nobody fails", { share });
  };

  const secondChances =
    passing?.kind === "marks"
      ? [
          passing.recovery && words.recovery,
          passing.carry > 0 &&
            t(
              "{count, plural, one {# failed subject goes along} other {# failed subjects go along}}",
              { count: passing.carry },
            ),
          passing.council && words.council,
        ].filter((chance) => typeof chance === "string")
      : [];

  return (
    <PageSection>
      <PageSectionTitle>{t("To pass the year")}</PageSectionTitle>
      <ListGroup>
        {isBySkill && <RuleRow icon={FlagIcon} label={t("Everyone moves on")} />}
        {passing?.kind === "always" && (
          <RuleRow icon={FlagIcon} label={t("Everyone moves on")} onOpen={open("passing")} />
        )}
        {passing?.kind === "marks" && (
          <>
            <RuleRow
              icon={FlagIcon}
              label={
                {
                  area: t({
                    description: "What a student has to pass: every group of subjects.",
                    message: "In each area",
                  }),
                  subject: t("In each subject"),
                  year: t("On the year’s average"),
                }[passing.by]
              }
              onOpen={open("scale")}
              value={toPassMark(scale)}
            />
            <RuleRow
              icon={RotateCcwIcon}
              label={t("If they don’t pass")}
              onOpen={open("passing")}
              value={
                secondChances.length > 0 ? secondChances.join(", ") : t("They repeat the grade")
              }
            />
          </>
        )}
        {passing?.kind === "credits" && (
          <RuleRow
            icon={FlagIcon}
            label={t({
              description: "What a high school student collects to graduate.",
              message: "Credits to graduate",
            })}
            value={passing.graduate ? format(passing.graduate) : t("Your school decides")}
          />
        )}
        <RuleRow
          icon={ClipboardCheckIcon}
          label={words.attendance}
          onOpen={open("attendance")}
          value={toAttendanceWords(attendance)}
        />
      </ListGroup>
    </PageSection>
  );
}

/** The group most of the school is in opens first, not the babies'. */
function findWidest(groups: readonly GradingGroup[]): number {
  const most = Math.max(0, ...groups.map(({ grades }) => grades.length));
  return groups.findIndex(({ grades }) => grades.length === most);
}

/** How marks are given and what it takes to pass, for one group of grades at a time. */
export function GradingScreen({
  canChange,
  groups,
  words,
  yearId,
}: {
  canChange: boolean;
  groups: GradingGroup[];
  words: GradingWords;
  yearId: string;
}) {
  const t = useExtracted();
  const [shown, setShown] = useState(() => findWidest(groups));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // A change can split one group of grades in two or join them.
  const group = groups[shown] ?? groups[0];
  const close = () => setSheet(null);

  if (!group) {
    return null;
  }

  const sheetProps = { group, onClose: close, yearId };

  return (
    <div className="flex flex-col gap-9">
      <PageSection className="gap-4">
        <PageSectionHeader>
          <PageSectionTitle>{words.marks}</PageSectionTitle>
          {canChange && (
            <Button onClick={() => setSheet("scale")} size="sm" variant="outline">
              {t({
                description: "Opens how a school gives marks, to change it.",
                message: "Change",
              })}
            </Button>
          )}
        </PageSectionHeader>
        {groups.length > 1 && (
          <Tabs
            onValueChange={(value) => setShown(Number(value))}
            value={String(groups.indexOf(group))}
          >
            <TabsList aria-label={t("Grade levels")}>
              {groups.map(({ name }, index) => (
                <TabsTrigger key={name} value={String(index)}>
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        {group.scale?.kind === "comment" ? (
          <p className="text-muted-foreground text-sm">
            {t("Teachers write how each student is doing.")}
          </p>
        ) : (
          group.scale && <ScaleBar scale={group.scale} />
        )}
        <SkillReportsSwitch canChange={canChange} group={group} key={group.name} yearId={yearId} />
        <HabitsOfWork
          canChange={canChange}
          group={group}
          key={`${group.name} habits`}
          yearId={yearId}
        />
      </PageSection>
      <PassingRules group={group} onOpen={canChange ? setSheet : undefined} words={words} />
      {sheet === "scale" && (
        <ScaleSheet {...sheetProps} title={groups.length > 1 ? group.name : words.marks} />
      )}
      {sheet === "attendance" && <AttendanceSheet {...sheetProps} title={words.attendance} />}
      {sheet === "passing" && <PassingSheet {...sheetProps} />}
    </div>
  );
}

export function GradingScreenSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-9">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-16 rounded-sm" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-4 w-28 rounded-sm" />
        <Skeleton className="h-4 w-full rounded-sm" />
        <Skeleton className="h-4 w-full rounded-sm" />
      </div>
    </div>
  );
}
