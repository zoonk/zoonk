"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { type NewRole } from "@zoonk/core/people/profile/inputs";
import { PAGE_TEXT_LIMITS } from "@zoonk/core/people/profile/page-limits";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { Toggle } from "@zoonk/ui/components/toggle";
import { BriefcaseIcon, GraduationCapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CompanyField, type PickedCompany } from "./company-field";
import { DateField, type TypedDate, readTypedDate, toTypedDate } from "./date-field";
import { EditSheet, LabeledField } from "./edit-sheet";
import { removePageRowAction, savePageRoleAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { RoleProof } from "./role-proof";
import { ShownRow } from "./shown-row";
import { SwitchRow } from "./switch-row";
import { useRowId } from "./use-row-id";

type Place = OwnPage["experience"][number];
type Role = Place["roles"][number];

export type EditedRole = { kind: NewRole["kind"]; place: Place | null; role: Role | null };

function useWords(kind: NewRole["kind"]) {
  const t = useExtracted();

  return kind === "work"
    ? {
        add: t({
          description: "Over the fields of a job somebody has or had, on their own page.",
          message: "Add your work",
        }),
        current: t({
          description: "A switch in a job's fields: the person still has it.",
          message: "I work here now",
        }),
        edit: t({
          description: "Over the fields of a job, on one's own page.",
          message: "Edit job",
        }),
        line: t({
          description: "The field for a job's one line, on one's own page.",
          message: "What you do there",
        }),
        pastLine: t({
          description: "The field for the one line of a job somebody left, on one's own page.",
          message: "What you did there",
        }),
        place: t({ description: "The field for where a job is.", message: "Company" }),
        title: t({
          description: "[job-title] The field for a job's title.",
          id: "jobTitle",
          message: "Title",
        }),
      }
    : {
        add: t({
          description: "Over the fields of a school or course, on one's own page.",
          message: "Add a school",
        }),
        current: t({
          description: "A switch in a school's fields: the person still studies there.",
          message: "I study here now",
        }),
        edit: t({
          description: "Over the fields of a school or course, on one's own page.",
          message: "Edit school",
        }),
        line: t({
          description: "The field for one line about what somebody studied.",
          message: "More about it",
        }),
        pastLine: null,
        place: t({ description: "The field for where somebody studied.", message: "School" }),
        title: t({
          description: "The field for a course, a degree or a subject somebody studied.",
          message: "What you studied",
        }),
      };
}

function getPicked(place: Place | null, role: Role | null): PickedCompany {
  return role?.organizationId ? { id: role.organizationId, mark: place?.brand ?? null } : null;
}

type Draft = {
  company: { name: string; picked: PickedCompany };
  ended: TypedDate;
  isCurrent: boolean;
  line: string;
  started: TypedDate;
  title: string;
};

function toRole({ draft, id, kind }: { draft: Draft; id: string; kind: NewRole["kind"] }) {
  const started = readTypedDate(draft.started);
  const ended = draft.isCurrent ? null : readTypedDate(draft.ended);

  if (started === "invalid" || ended === "invalid") {
    return null;
  }

  return {
    ended,
    id,
    isCurrent: draft.isCurrent,
    kind,
    line: draft.line,
    organizationId: draft.company.picked?.id ?? null,
    placeName: draft.company.name.trim(),
    started,
    title: draft.title.trim(),
  };
}

function toMonths({ month, year }: { month: number | null; year: number }, missing: number) {
  return year * 12 + (month ?? missing);
}

function endsBeforeStart(role: ReturnType<typeof toRole>): boolean {
  return Boolean(
    role?.started && role.ended && toMonths(role.started, 1) > toMonths(role.ended, 12),
  );
}

/** The same fields hold either; only their names change. */
function KindPicker({
  onChange,
  value,
}: {
  onChange: (kind: NewRole["kind"]) => void;
  value: NewRole["kind"];
}) {
  const t = useExtracted();

  const kinds = [
    {
      icon: BriefcaseIcon,
      kind: "work",
      name: t({
        description: "One of two kinds of thing to add: somewhere they worked.",
        message: "Work",
      }),
    },
    {
      icon: GraduationCapIcon,
      kind: "school",
      name: t({
        description: "One of two kinds of thing to add: somewhere they studied.",
        message: "School",
      }),
    },
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-2">
      {kinds.map(({ icon: Icon, kind, name }) => (
        <Toggle
          key={kind}
          onPressedChange={() => onChange(kind)}
          pressed={kind === value}
          type="button"
          variant="outline"
        >
          <Icon aria-hidden="true" />
          {name}
        </Toggle>
      ))}
    </div>
  );
}

function RoleFields({
  draft,
  isBackwards,
  kind,
  onChange: change,
}: {
  draft: Draft;
  isBackwards: boolean;
  kind: NewRole["kind"];
  onChange: (next: Partial<Draft>) => void;
}) {
  const t = useExtracted();
  const words = useWords(kind);

  return (
    <>
      <LabeledField value={draft.title} label={words.title}>
        {(field) => (
          <Input
            autoComplete="off"
            {...field}
            maxLength={PAGE_TEXT_LIMITS.roleTitle}
            onChange={(event) => change({ title: event.target.value })}
            value={draft.title}
          />
        )}
      </LabeledField>
      <CompanyField
        isSchool={kind === "school"}
        label={words.place}
        limit={PAGE_TEXT_LIMITS.placeName}
        name={draft.company.name}
        onChange={(company) => change({ company })}
        picked={draft.company.picked}
      />
      <DateField
        label={t({ description: "When a job or a course started.", message: "Start date" })}
        onChange={(started) => change({ started })}
        value={draft.started}
      />
      <div className="flex flex-col gap-2">
        <DateField
          disabledValue={
            draft.isCurrent
              ? t({
                  description: "In the place of a job's end, while somebody still has it.",
                  message: "Now",
                })
              : undefined
          }
          label={t({ description: "When a job or a course ended.", message: "End date" })}
          onChange={(ended) => change({ ended })}
          value={draft.ended}
        />
        {isBackwards && (
          <p className="text-destructive-text text-sm" role="alert">
            {t({
              description: "Under the dates of a job, when its end is earlier than its start.",
              message: "This ends before it starts.",
            })}
          </p>
        )}
        <SwitchRow
          isOn={draft.isCurrent}
          label={words.current}
          onChange={(isCurrent) => change({ isCurrent })}
        />
      </div>
      <LabeledField
        value={draft.line}
        label={draft.isCurrent ? words.line : (words.pastLine ?? words.line)}
      >
        {(field) => (
          <Textarea
            className="min-h-20"
            {...field}
            maxLength={PAGE_TEXT_LIMITS.roleLine}
            onChange={(event) => change({ line: event.target.value })}
            value={draft.line}
          />
        )}
      </LabeledField>
    </>
  );
}

function toDraft({ kind, place, role }: EditedRole): Draft {
  return {
    company: { name: role?.placeName ?? "", picked: getPicked(place, role) },
    ended: toTypedDate(role?.ended ?? null),
    isCurrent: role?.isCurrent ?? kind === "work",
    line: role?.line ?? "",
    started: toTypedDate(role?.started ?? null),
    title: role?.title ?? "",
  };
}

/** One job or school: who, what, when, and whether people see it. */
export function RoleSheet({ edited, onClose }: { edited: EditedRole; onClose: () => void }) {
  const { role } = edited;
  const [kind, setKind] = useState(edited.kind);
  const words = useWords(kind);
  const { page } = useOwnPage();
  const id = useRowId(role?.id);
  // The sheet stays open while its switch and its proof change what the page has.
  const place =
    page.experience.find(({ roles }) => roles.some((row) => row.id === id)) ?? edited.place;

  const current = place?.roles.find((row) => row.id === id) ?? role;

  const [changes, setChanges] = useState<Partial<Draft>>({});
  const draft = { ...toDraft({ ...edited, place, role: current }), ...changes };

  const change = (next: Partial<Draft>) => setChanges((before) => ({ ...before, ...next }));
  const row = toRole({ draft, id, kind });
  const typed = [draft.title.trim(), draft.company.name.trim(), draft.line.trim()];
  const { isPending, save } = usePageSave();
  const isBackwards = endsBeforeStart(row);
  const isReady = Boolean(row?.title && row.placeName) && !isBackwards;

  return (
    <EditSheet
      isBusy={isPending}
      isReady={isReady}
      startsTyping={!role}
      onClose={onClose}
      onRemove={
        role
          ? () =>
              save({
                action: () => removePageRowAction({ id, section: "roles" }),
                onSaved: onClose,
              })
          : undefined
      }
      onSave={() =>
        row &&
        save({ action: () => savePageRoleAction({ isNew: !role, row }), onSaved: onClose, typed })
      }
      title={role ? words.edit : words.add}
    >
      {!role && <KindPicker onChange={setKind} value={kind} />}
      <RoleFields draft={draft} isBackwards={isBackwards} kind={kind} onChange={change} />
      {current && place && (
        <>
          <ShownRow id={id} isShown={current.isShown} section="roles" typed={typed} />
          {kind === "work" && current.organizationId === row?.organizationId && (
            <RoleProof company={place.name} role={current} />
          )}
        </>
      )}
    </EditSheet>
  );
}
