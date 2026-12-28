"use client";

import { useChange } from "@/lib/use-change";
import { makeNextYearAction } from "@/lib/year-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { formatIsoDateRange } from "@zoonk/utils/date-format";
import { ArrowRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { NamesSkeleton } from "../student-app/list-skeleton";
import {
  LEAVES,
  type NextGroup,
  STAYS,
  StudentsSheet,
  UNSAID,
  type Ways,
} from "./next-year-students";

const NEW = "new";

const keyOf = ({ classId, gradeKey }: Pick<NextGroup, "classId" | "gradeKey">) =>
  `${classId} ${gradeKey}`;

const toGoing = (to: string) => (to === LEAVES || to === NEW ? to : { classId: to });

function GroupRow({
  apart,
  group,
  names,
  onOpen,
  onPick,
  to,
}: {
  /** How many don't go with their class. */
  apart: number;
  group: NextGroup;
  names: ReadonlyMap<string, string>;
  onOpen: () => void;
  onPick: (to: string) => void;
  to: string;
}) {
  const t = useExtracted();

  return (
    <ListRow className="items-center">
      <ListRowContent className="min-w-14">
        <ListRowTitle>{group.className}</ListRowTitle>
        {group.gradeName && <ListRowDescription>{group.gradeName}</ListRowDescription>}
      </ListRowContent>
      <Button className="shrink-0" onClick={onOpen} size="sm" variant="outline">
        {apart > 0
          ? t("{count, plural, one {# student} other {# students}}, {apart} apart", {
              apart: String(apart),
              count: group.students.length,
            })
          : t("{count, plural, one {# student} other {# students}}", {
              count: group.students.length,
            })}
      </Button>
      <ArrowRightIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      <NativeSelect
        aria-invalid={to === UNSAID || undefined}
        aria-label={t("Where {name} goes", { name: group.className })}
        className="w-52 min-w-0 shrink"
        onChange={(event) => onPick(event.target.value)}
        size="sm"
        value={to}
      >
        {to === UNSAID && (
          <NativeSelectOption disabled value={UNSAID}>
            {t({
              description: "Over the classes a group can go to next year.",
              message: "Pick a class",
            })}
          </NativeSelectOption>
        )}
        {group.choices.map((classId) => (
          <NativeSelectOption key={classId} value={classId}>
            {names.get(classId)}
          </NativeSelectOption>
        ))}
        {group.newClass && (
          <NativeSelectOption value={NEW}>
            {t({
              description: "A class that would be made for next year, such as 8B.",
              message: "{name}, new",
              values: { name: group.newClass },
            })}
          </NativeSelectOption>
        )}
        <NativeSelectOption value={LEAVES}>{t("Finish school here")}</NativeSelectOption>
      </NativeSelect>
    </ListRow>
  );
}

function Going({ count, label }: { count: number; label: string }) {
  const t = useExtracted();

  return (
    count > 0 && (
      <div className="flex flex-col gap-1">
        <BigQuantity>
          {t("{count, plural, one {# student} other {# students}}", { count })}
        </BigQuantity>
        <span className="text-muted-foreground text-sm">{label}</span>
      </div>
    )
  );
}

/** Next year as it would be, for the office to put right before it's made. */
export function NextYear({
  classes,
  groups,
  next: { ends, name, starts },
  yearId,
}: {
  classes: { id: string; name: string }[];
  groups: NextGroup[];
  next: { ends: string; name: string; starts: string };
  yearId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const today = useIsoToday();
  const router = useRouter();
  const { change, pending } = useChange();
  const [open, setOpen] = useState<string | null>(null);

  const [going, setGoing] = useState<Ways>(() =>
    Object.fromEntries(groups.map((group) => [keyOf(group), group.to])),
  );

  const [ways, setWays] = useState<Ways>(() =>
    Object.fromEntries(
      groups.flatMap(({ students }) =>
        students.flatMap(({ id, stays }) => (stays ? [[id, STAYS]] : [])),
      ),
    ),
  );

  const names = new Map(classes.map(({ id, name: className }) => [id, className]));
  const opened = groups.find((group) => keyOf(group) === open);
  const isReady = groups.every((group) => going[keyOf(group)]);

  const everyWay = groups.flatMap((group) =>
    group.students.map(({ id }) => ways[id] || going[keyOf(group)] || UNSAID),
  );

  const count = (isIn: (way: string) => boolean) => everyWay.filter((way) => isIn(way)).length;

  function make() {
    change(
      () =>
        makeNextYearAction({
          exceptions: Object.entries(ways).flatMap(([enrollmentId, to]) =>
            to ? [{ enrollmentId, to: to === STAYS || to === LEAVES ? to : { classId: to } }] : [],
          ),
          groups: groups.map((group) => ({
            classId: group.classId,
            gradeKey: group.gradeKey,
            to: toGoing(going[keyOf(group)] ?? LEAVES),
          })),
          yearId,
        }),
      {
        onDone: ({ yearId: made }) => router.replace(`/settings/year?year=${made}`),
        why: {
          alreadyThere: t("{year} is already there.", { year: name }),
          nameTaken: t("There’s already a class with that name."),
        },
      },
    );
  }

  return (
    <>
      <div className="flex flex-col gap-7">
        <p className="text-muted-foreground text-sm">
          {formatIsoDateRange({ end: ends, locale, start: starts, today })}
        </p>
        <div className="flex flex-wrap items-start gap-x-14 gap-y-6">
          <Going
            count={count((way) => way === UNSAID)}
            label={t({
              description: "Under how many students nobody placed in a class for next year yet.",
              message: "to place",
            })}
          />
          <Going
            count={count((way) => way !== UNSAID && way !== LEAVES)}
            label={t({
              description: "Under how many students go on to the next school year. {year} is 2027.",
              message: "go on to {year}",
              values: { year: name },
            })}
          />
          <Going
            count={count((way) => way === LEAVES)}
            label={t({
              description: "Under how many students won't be at this school next year.",
              message: "finish here",
            })}
          />
        </div>
        <ListGroup>
          {groups.map((group) => {
            const key = keyOf(group);

            return (
              <GroupRow
                apart={group.students.filter(({ id }) => ways[id]).length}
                group={group}
                key={key}
                names={names}
                onOpen={() => setOpen(key)}
                onPick={(to) => setGoing({ ...going, [key]: to })}
                to={going[key] ?? UNSAID}
              />
            );
          })}
        </ListGroup>
        {opened && (
          <StudentsSheet
            group={opened}
            names={names}
            onChange={(changed) => setWays({ ...ways, ...changed })}
            onClose={() => setOpen(null)}
            ways={ways}
          />
        )}
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            className="w-full lg:w-auto"
            disabled={!isReady}
            onClick={make}
            size="lg"
          >
            {t({
              description: "[create] Makes the next school year with the classes shown.",
              message: "Make {year}",
              values: { year: name },
            })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

const ROWS = ["w-10", "w-12", "w-9", "w-14"];

export function NextYearSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-7">
      <Skeleton className="h-11 w-52 rounded-lg" />
      <NamesSkeleton trailing={<Skeleton className="h-7.5 w-36 rounded-md" />} widths={ROWS} />
    </div>
  );
}
