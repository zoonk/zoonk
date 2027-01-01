"use client";

import { getSchoolSubject } from "@/lib/school-subject";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { CommandItem } from "@zoonk/ui/components/command";
import { BookOpenIcon, CalendarPlusIcon, ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ItemCode } from "../library/item-code";
import { ClassCircle } from "../look/class-circle";
import { useRoleName } from "../people/role-name";
import { type SearchRow } from "./build-groups";

/** Who, a person or a class, is a circle. What is an icon. */
const WHO = 28;

/** A phone has no room for a row's detail beside its name, so it goes under it there. */
function RowText({ children, detail }: { children: React.ReactNode; detail?: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-2">
      <span className="min-w-0 truncate sm:flex-1">{children}</span>
      {detail && (
        <span className="text-muted-foreground text-xs max-sm:truncate sm:max-w-1/2 sm:truncate sm:text-right">
          {detail}
        </span>
      )}
    </span>
  );
}

function PersonText({ person }: { person: Extract<SearchRow, { kind: "person" }>["person"] }) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const { children, classes, family, hasLeft, id, name, roles } = person;

  const detail = [
    family,
    ...classes.map((one) => one.name),
    ...new Set(roles.map((role) => nameRole(role))),
    ...children,
    hasLeft && t("Left the school"),
  ];

  return (
    <>
      {/* From `sm`, an icon's room, so names line up with every other row's. */}
      <span className="flex shrink-0 sm:-mx-1.5">
        <PersonFace isNamed person={{ id, name }} size={WHO} />
      </span>
      <RowText detail={detail.filter(Boolean).join(", ")}>{name}</RowText>
    </>
  );
}

function TaskText({
  row: { filled, icon: Icon, label },
}: {
  row: Extract<SearchRow, { kind: "task" }>;
}) {
  const formatDate = useFormatIsoDate();
  const { className, day, person, subject } = filled;

  return (
    <>
      <Icon aria-hidden="true" />
      <RowText
        detail={[person, className, subject, day && formatDate(day, "row")]
          .filter(Boolean)
          .join(", ")}
      >
        {label}
      </RowText>
    </>
  );
}

function PlanText({
  row: { className, day, title },
}: {
  row: Extract<SearchRow, { kind: "plan" }>;
}) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  const label = t({
    description: "Opens a lesson plan about to be saved for one class, such as “7B”.",
    message: "Plan for {className}",
    values: { className },
  });

  return (
    <RowText detail={[label, day && formatDate(day, "row")].filter(Boolean).join(", ")}>
      <ItemLine text={title} />
    </RowText>
  );
}

function RowContent({ row }: { row: SearchRow }) {
  if (row.kind === "class") {
    return (
      <>
        <span className="flex shrink-0 sm:-mx-1.5">
          <ClassCircle isNamed name={row.name} size={WHO} />
        </span>
        <RowText>{row.name}</RowText>
      </>
    );
  }

  if (row.kind === "item") {
    return (
      <>
        <BookOpenIcon aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col">
          {row.item.code && <ItemCode>{row.item.code}</ItemCode>}
          <span className="truncate">
            <ItemLine text={row.item.title} />
          </span>
        </span>
      </>
    );
  }

  if (row.kind === "person") {
    return <PersonText person={row.person} />;
  }

  if (row.kind === "plan") {
    return (
      <>
        <CalendarPlusIcon aria-hidden="true" />
        <PlanText row={row} />
      </>
    );
  }

  if (row.kind === "pick") {
    return (
      <>
        <row.icon aria-hidden="true" />
        <RowText>{row.label}</RowText>
        <ChevronRightIcon aria-hidden="true" className="rtl:rotate-180" />
      </>
    );
  }

  if (row.kind === "subject") {
    return (
      <>
        <span className="flex size-4 shrink-0 items-center justify-center">
          <SubjectGlyph subject={getSchoolSubject(row.subjectKey)} />
        </span>
        <RowText>
          <ItemLine text={row.name} />
        </RowText>
      </>
    );
  }

  return <TaskText row={row} />;
}

/** Its page opens with what was said filled in. Choosing a class keeps the box open. */
export function SearchOption({
  onOpen,
  onPick,
  row,
}: {
  onOpen: () => void;
  onPick: (row: Extract<SearchRow, { kind: "pick" }>) => void;
  row: SearchRow;
}) {
  return row.kind === "pick" ? (
    <CommandItem aria-haspopup="listbox" onClick={() => onPick(row)} value={row}>
      <RowContent row={row} />
    </CommandItem>
  ) : (
    <CommandItem onClick={onOpen} render={<LearnLink href={row.href} />} value={row}>
      <RowContent row={row} />
    </CommandItem>
  );
}
