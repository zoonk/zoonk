"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { type SkillTestOptions } from "@zoonk/core/skill-tests/skill-test-contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useCefrName } from "@zoonk/learn/language/level-test/level-test-parts";
import { TestOfferCards } from "@zoonk/learn/placement-test/test-offer";
import { useSkillTestName } from "@zoonk/learn/skill-test/skill-test-names";
import { type SkillTestOption } from "@zoonk/learn/skill-test/skill-test-types";
import { toLocalDay } from "@zoonk/learn/skill-test/to-local-day";
import { Button } from "@zoonk/ui/components/button";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { RowChevron, RowPlus } from "@zoonk/ui/components/row-chevron";
import { SkillWork } from "@zoonk/ui/patterns/person-page/skill-row";
import { ImageIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { skillTestHref } from "../lib/skill-test/skill-test-href";
import { LearnThis } from "../people/learn-this";
import { editSkillSheet } from "../people/own/own-sheets";
import { useSkillDetail, useSkillName } from "../people/use-skill-words";

type OwnSkillRow = OwnPage["skills"][number];

function toValue({ target }: SkillTestOption) {
  return target.kind === "course" ? `${target.courseId}:${target.courseLevel}` : target.level;
}

/** A passed one shows its check on the page, and one with a date can't start before it. */
function canStart({ retryAt, testedAt }: SkillTestOption) {
  return !testedAt && !retryAt;
}

function useCards(options: readonly SkillTestOption[]) {
  const getName = useSkillTestName();
  const getLevelName = useCefrName();
  const hasOneTitle = new Set(options.map(({ title }) => title)).size === 1;

  return options.map((option) => {
    const { level, title } = getName(option);
    const { target, topics } = option;

    return {
      label: hasOneTitle ? level : `${title} · ${level}`,
      line: target.kind === "course" ? topics.join(", ") : getLevelName(target.level),
      value: toValue(option),
    };
  });
}

function renderCheck() {
  return <DoneMark className="size-3.5" key="check" />;
}

/** The one test a skill has: how long it is and what passing gives. The sheet's title names it. */
function OnlyTest({ minutes, name }: { minutes: number; name: string }) {
  const t = useExtracted();

  return (
    <TestOfferCards
      cards={[
        {
          label: (
            <span className="flex flex-wrap items-center gap-x-1">
              {t.rich("Pass for a <check></check> on your page", { check: renderCheck })}
            </span>
          ),
          mark: "test",
          minutes,
          value: "only",
        },
      ]}
      label={name}
      onChange={() => null}
      value="only"
    />
  );
}

/** Opens what's left to learn until then. */
function NextTry({ failedId, retryAt }: { failedId: string; retryAt: string }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <ListRowLink className="items-center gap-4 py-2" href={`/skill-test/${failedId}`}>
      <DateLeaf isoDate={toLocalDay(retryAt)} locale={locale} />
      <span className="flex-1 text-base font-medium">{t("Your next try")}</span>
    </ListRowLink>
  );
}

function Offers({
  name,
  onPick,
  picked,
  tests,
}: {
  name: string;
  onPick: (value: string) => void;
  picked: SkillTestOption | undefined;
  tests: SkillTestOptions;
}) {
  const t = useExtracted();
  const ready = tests.options.filter((option) => canStart(option));
  const cards = useCards(ready);
  const waits = tests.options.find(({ retryAt }) => retryAt !== null);

  if (ready.length === 0) {
    return waits?.failedId && waits.retryAt ? (
      <NextTry failedId={waits.failedId} retryAt={waits.retryAt} />
    ) : null;
  }

  return ready.length === 1 ? (
    <OnlyTest
      minutes={tests.moreTime ? tests.passRules.extendedMinutes : tests.passRules.minutes}
      name={name}
    />
  ) : (
    <TestOfferCards
      cards={cards}
      label={t("Level")}
      onChange={onPick}
      value={picked ? toValue(picked) : ""}
    />
  );
}

function WhereUsed({ onPress, skill }: { onPress: () => void; skill: OwnSkillRow }) {
  const t = useExtracted();
  const isUsed = skill.projectIds.length > 0 || skill.roleIds.length > 0;

  return (
    <ListGroup>
      <ListRowButton chevron={false} onClick={onPress}>
        <ListRowIcon>
          <ImageIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {isUsed
              ? t({
                  description:
                    "On somebody's own skill: the jobs, schools and projects it's tied to.",
                  message: "Where you used it",
                })
              : t({
                  description:
                    "A row on somebody's own skill: opens the projects and jobs to tie it to.",
                  message: "Show where you used it",
                })}
          </ListRowTitle>
        </ListRowContent>
        <SkillWork brands={skill.brands} pictures={skill.pictures} />
        {isUsed ? <RowChevron /> : <RowPlus />}
      </ListRowButton>
    </ListGroup>
  );
}

/**
 * A skill of one's own without a check yet: the test that gives it one, at the level they finished
 * or at the one they pick for words they typed, and where it shows.
 */
export function OwnSkillSheet({
  onClose,
  onEdit,
  skill,
  tests,
}: {
  onClose: () => void;
  onEdit: () => void;
  skill: OwnSkillRow;
  tests: SkillTestOptions | null;
}) {
  const t = useExtracted();
  const getName = useSkillName();
  const getDetail = useSkillDetail();
  const name = getName(skill);
  const ready = (tests?.options ?? []).filter((option) => canStart(option));

  const [value, setValue] = useState(() => {
    const first = ready.find(({ isSuggested }) => isSuggested) ?? ready[0];
    return first && toValue(first);
  });

  const picked = ready.find((option) => toValue(option) === value);

  // One they passed at a level says so over the other levels.
  const line =
    getDetail(skill) ||
    (ready.length > 1 &&
      t({
        description: "Under a skill somebody typed, over the levels its test comes in.",
        message: "Pick a level to test",
      }));

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup className="max-h-[92dvh]" opensOnField={false}>
        <SheetHeader>
          <div className="flex items-start justify-between gap-2">
            <DrawerTitle className="wrap-anywhere">{name}</DrawerTitle>
            {skill.isTyped && (
              <Button
                {...editSkillSheet.opener}
                aria-label={t({
                  description: "Over the fields of something somebody can do.",
                  message: "Edit skill",
                })}
                className="-my-1 shrink-0"
                onClick={onEdit}
                size="icon-sm"
                variant="ghost"
              >
                <PencilIcon aria-hidden="true" />
              </Button>
            )}
          </div>
          {line && <DrawerDescription>{line}</DrawerDescription>}
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-5 pt-3">
          {tests && <Offers name={name} onPick={setValue} picked={picked} tests={tests} />}
          <WhereUsed onPress={onEdit} skill={skill} />
        </DrawerContent>
        {(picked || skill.isTyped) && (
          <DrawerFooter>
            {skill.isTyped && (
              <LearnThis
                goal={t({
                  description:
                    "The goal somebody's plan starts from, in the learner's own voice. {skill} is what they want to learn.",
                  message: "Learn {skill}",
                  values: { skill: name },
                })}
                variant={picked ? "outline" : "default"}
              />
            )}
            {picked && (
              <EnterLink
                href={skillTestHref({
                  profileSkillId: skill.isTyped ? skill.id : undefined,
                  target: picked.target,
                })}
                size="lg"
              >
                {t({
                  description: "Opens the test of somebody's skill. A button.",
                  message: "Take the test",
                })}
              </EnterLink>
            )}
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
}
