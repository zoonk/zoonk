"use client";

import { removeCurriculumAction, setCurriculumAction } from "@/lib/grading-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@zoonk/ui/components/tabs";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Named = { key: string; name: string };
type Followed = { curriculum: string | null; grade: string; subject: string };

/** A curriculum with the subjects and grades it says something about. */
export type CurriculumOption = {
  counts: { grade: string; subject: string }[];
  id: string;
  isOwn: boolean;
  name: string;
  publisherId: string;
};

const NONE = "";
const MIXED = "mixed";

function SubjectChoice({
  followed,
  grades,
  options,
  subject,
  yearId,
}: {
  followed: readonly Followed[];
  grades: readonly string[];
  options: readonly CurriculumOption[];
  subject: Named;
  yearId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const mine = followed.filter((one) => one.subject === subject.key && grades.includes(one.grade));

  const chosen = new Set(mine.map(({ curriculum }) => curriculum ?? NONE));
  const [only = NONE] = chosen;
  const value = chosen.size > 1 ? MIXED : only;

  const none = t({
    description: "A subject that follows no official curriculum.",
    message: "None",
  });

  const fitting = options.filter(
    ({ counts, publisherId }) =>
      chosen.has(publisherId) ||
      counts.some((count) => count.subject === subject.key && grades.includes(count.grade)),
  );

  const mixed = t({
    description: "A subject whose grades follow different curricula.",
    message: "Different by grade",
  });

  const shown =
    value === MIXED
      ? mixed
      : (options.find(({ publisherId }) => publisherId === value)?.name ?? none);

  return (
    <SelectRow
      label={subject.name}
      onChange={(next) =>
        change(() =>
          setCurriculumAction({
            curriculum: next === NONE ? null : next,
            grades: mine.map(({ grade }) => grade),
            subject: subject.key,
            yearId,
          }),
        )
      }
      pending={pending}
      shown={shown}
      value={value}
    >
      {value === MIXED && (
        <option disabled value={MIXED}>
          {mixed}
        </option>
      )}
      <option value={NONE}>{none}</option>
      {fitting.map(({ name, publisherId }) => (
        <option key={publisherId} value={publisherId}>
          {name}
        </option>
      ))}
    </SelectRow>
  );
}

function OwnCurriculum({
  option: { id, name },
  yearId,
}: {
  option: CurriculumOption;
  yearId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [asking, setAsking] = useState(false);

  return (
    <ListRow className="items-center">
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      <Button
        aria-label={t("Remove {name}", { name })}
        edge="end"
        onClick={() => setAsking(true)}
        size="icon-sm"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
      <AlertDialog onOpenChange={setAsking} open={asking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Remove {name}?", { name })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("Subjects that follow it won’t follow any curriculum until you pick another.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={pending}
              enter="off"
              onClick={() =>
                change(() => removeCurriculumAction({ frameworkId: id, yearId }), {
                  onDone: () => setAsking(false),
                  why: { inUse: t("Classes already taught from it, so it stays.") },
                })
              }
              variant="destructive"
            >
              {t({ description: "Deletes a curriculum the school brought.", message: "Remove it" })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListRow>
  );
}

/** What each subject follows, stage by stage. It saves as it's picked. */
export function CurriculumChoices({
  followed,
  options,
  stages,
  subjects,
  yearId,
}: {
  followed: Followed[];
  options: CurriculumOption[];
  stages: (Named & { grades: string[] })[];
  subjects: Named[];
  yearId: string;
}) {
  const t = useExtracted();

  const [shown, setShown] = useState(
    () =>
      stages.find(({ grades }) =>
        followed.some(({ curriculum, grade }) => curriculum && grades.includes(grade)),
      )?.key ?? "",
  );

  const stage = stages.find(({ key }) => key === shown) ?? stages[0];
  const own = options.filter(({ isOwn }) => isOwn);

  if (!stage) {
    return null;
  }

  const inStage = subjects.filter(({ key }) =>
    followed.some(({ grade, subject }) => subject === key && stage.grades.includes(grade)),
  );

  return (
    <div className="flex flex-col gap-9">
      <div className="flex flex-col gap-5">
        {stages.length > 1 && (
          <Tabs onValueChange={(value) => setShown(String(value))} value={stage.key}>
            <TabsList aria-label={t("Grade levels")}>
              {stages.map(({ key, name }) => (
                <TabsTrigger key={key} value={key}>
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        <ListGroup>
          {inStage.map((subject) => (
            <SubjectChoice
              followed={followed}
              grades={stage.grades}
              key={`${stage.key} ${subject.key}`}
              options={options}
              subject={subject}
              yearId={yearId}
            />
          ))}
        </ListGroup>
      </div>
      {own.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Your school’s own")}</PageSectionTitle>
          <ListGroup>
            {own.map((option) => (
              <OwnCurriculum key={option.id} option={option} yearId={yearId} />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </div>
  );
}

const ROWS = ["w-24", "w-36", "w-20", "w-32", "w-28"];

export function CurriculumChoicesSkeleton() {
  return (
    <ListGroup aria-hidden="true">
      {ROWS.map((width) => (
        <ListRow className="items-center" key={width}>
          <ListRowContent>
            <Skeleton className={`${width} h-3.5 rounded-sm`} />
          </ListRowContent>
          <Skeleton className="h-3.5 w-28 rounded-sm" />
        </ListRow>
      ))}
    </ListGroup>
  );
}
