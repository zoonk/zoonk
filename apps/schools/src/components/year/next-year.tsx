"use client";

import { FormSheet } from "@/components/app/form-sheet";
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
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ArrowRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Student = { id: string; name: string; stays: boolean };

/** One class's students of one grade, who go together unless someone says otherwise. */
export type NextGroup = {
  choices: string[];
  classId: string;
  className: string;
  gradeKey: string;
  /** The grade, where the class has more than one. */
  gradeName: string | null;
  /** What a class made for them would be called. */
  newClass: string | null;
  students: Student[];
  /** A class, "new", "leaves", or nothing while the office has to say. */
  to: string;
};

const LEAVES = "leaves";
const NEW = "new";
const STAYS = "stays";
const UNSAID = "";

const keyOf = ({ classId, gradeKey }: Pick<NextGroup, "classId" | "gradeKey">) =>
  `${classId} ${gradeKey}`;

const toGoing = (to: string) => (to === LEAVES || to === NEW ? to : { classId: to });

type Ways = Record<string, string>;

/** Where each student of a class goes, for the few who don't go with it. */
function StudentsSheet({
  group,
  names,
  onChange,
  onClose,
  ways,
}: {
  group: NextGroup;
  names: ReadonlyMap<string, string>;
  onChange: (ways: Ways) => void;
  onClose: () => void;
  ways: Ways;
}) {
  const t = useExtracted();
  const [draft, setDraft] = useState(ways);

  return (
    <FormSheet
      action={t("Done")}
      busy={false}
      onClose={onClose}
      onSubmit={() => {
        onChange(draft);
        onClose();
      }}
      title={group.className}
    >
      <ListGroup>
        {group.students.map(({ id, name }) => (
          <ListRow className="items-center" key={id}>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            <NativeSelect
              aria-label={name}
              onChange={(event) => setDraft({ ...draft, [id]: event.target.value })}
              size="sm"
              value={draft[id] ?? UNSAID}
            >
              <NativeSelectOption value={UNSAID}>
                {t({
                  description: "A student who goes where their class goes.",
                  message: "With the class",
                })}
              </NativeSelectOption>
              {group.choices.map((classId) => (
                <NativeSelectOption key={classId} value={classId}>
                  {names.get(classId)}
                </NativeSelectOption>
              ))}
              <NativeSelectOption value={STAYS}>
                {t({
                  description: "A student who repeats the same grade.",
                  message: "Same grade again",
                })}
              </NativeSelectOption>
              <NativeSelectOption value={LEAVES}>
                {t({
                  description: "A student who won't be at this school.",
                  message: "Leaves the school",
                })}
              </NativeSelectOption>
            </NativeSelect>
          </ListRow>
        ))}
      </ListGroup>
    </FormSheet>
  );
}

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
      <ListRowContent>
        <ListRowTitle>{group.className}</ListRowTitle>
        {group.gradeName && <ListRowDescription>{group.gradeName}</ListRowDescription>}
      </ListRowContent>
      <Button onClick={onOpen} size="sm" variant="ghost">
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
        className="w-36 shrink-0"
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
        <NativeSelectOption value={LEAVES}>{t("Finish here")}</NativeSelectOption>
      </NativeSelect>
    </ListRow>
  );
}

/** Next year as it would be, for the office to put right before it's made. */
export function NextYear({
  classes,
  groups,
  name,
  yearId,
}: {
  classes: { id: string; name: string }[];
  groups: NextGroup[];
  name: string;
  yearId: string;
}) {
  const t = useExtracted();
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

  const moving = groups.reduce(
    (sum, group) =>
      sum + group.students.filter(({ id }) => (ways[id] || going[keyOf(group)]) !== LEAVES).length,
    0,
  );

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
        <BigQuantity>
          {t("{count, plural, one {# student} other {# students}}", { count: moving })}
        </BigQuantity>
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
              description: "Makes the next school year with the classes shown.",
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
      <ListGroup>
        {ROWS.map((width) => (
          <ListRow className="items-center" key={width}>
            <ListRowContent>
              <Skeleton className={`${width} h-3.5 rounded-sm`} />
            </ListRowContent>
            <Skeleton className="h-7.5 w-36 rounded-md" />
          </ListRow>
        ))}
      </ListGroup>
    </div>
  );
}
