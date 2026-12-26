"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { useChange } from "@/components/use-change";
import { correctProofAction } from "@/lib/actions/proof-actions";
import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MAX_TEXT = 200;

const KEYS = ["doneOn", "personName", "taughtAt", "taughtBy", "taughtOn"] as const;

type Said = Record<(typeof KEYS)[number], string>;

/** All of a record that somebody can correct, or that says what they can. */
type Correctable = Pick<ProofRecord, "doneOn" | "id" | "name" | "source" | "taught">;

function toSaid({ doneOn, name, taught }: Correctable): Said {
  return {
    doneOn,
    personName: name,
    taughtAt: taught?.at ?? "",
    taughtBy: taught?.by ?? "",
    taughtOn: taught?.on ?? "",
  };
}

/** A field left empty says nothing, and what was there stays. */
function listChanges(before: Said, after: Said): Partial<Said> {
  return Object.fromEntries(
    KEYS.map((key) => [key, after[key].trim()] as const).filter(
      ([key, value]) => value !== "" && value !== before[key],
    ),
  );
}

/** What Zoonk measured itself has no field here. */
function CorrectSheet({
  company,
  onClose,
  record,
  today,
}: {
  company: string;
  onClose: () => void;
  record: Correctable;
  today: string;
}) {
  const t = useExtracted();
  const id = useId();
  const { change, pending } = useChange();
  const before = toSaid(record);
  const [said, setSaid] = useState(before);
  const [why, setWhy] = useState("");
  const changes = listChanges(before, said);
  const isFromOutside = record.source === "elsewhere" || record.source === "beforeZoonk";
  // All of it, or the part of one of ours that somebody taught.
  const isTaught = !isFromOutside && before.taughtOn !== "";

  const fields = [
    {
      isShown: true,
      key: "personName",
      label: t({
        description: "[profile-or-buddy-name] A field: somebody's name on their training record.",
        message: "Name",
      }),
      type: "text",
    },
    { isShown: isFromOutside, key: "doneOn", label: t("Day"), type: "date" },
    {
      isShown: isTaught,
      key: "taughtOn",
      label:
        record.source === "here"
          ? t({
              description:
                "Label of a field: the day somebody taught a part of a training in a room.",
              message: "Taught on",
            })
          : t("Day"),
      type: "date",
    },
    {
      isShown: isTaught,
      key: "taughtAt",
      label: t({
        description: "Label of a field: the room or address where a training happened.",
        message: "Taught at",
      }),
      type: "text",
    },
    {
      isShown: isTaught || record.source === "elsewhere",
      key: "taughtBy",
      label: t({
        description: "Label of a field: the person who taught a training in a room.",
        message: "Taught by",
      }),
      type: "text",
    },
  ] as const;

  const isAhead = said.doneOn > today || said.taughtOn > today;

  const save = () =>
    change(
      () =>
        correctProofAction({ company, input: { changes, proofId: record.id, why: why.trim() } }),
      {
        onReady: onClose,
        refusals: {
          afterItsEnd: t({
            description:
              "Somebody corrected the day of a certificate from elsewhere to one after the day it's good until.",
            message: "That’s after this certificate ended.",
          }),
          alreadyCorrected: t({
            description: "Two people corrected the same training record at once.",
            message: "Somebody corrected this one already.",
          }),
        },
      },
    );

  return (
    <FactSheet
      busy={pending}
      disabled={Object.keys(changes).length === 0 || why.trim() === "" || isAhead}
      done={t({
        description: "A button. Saves a corrected training record beside the wrong one.",
        message: "Correct it",
      })}
      onClose={onClose}
      onDone={save}
      title={record.name}
    >
      {fields.map(
        ({ isShown, key, label, type }) =>
          isShown && (
            <Field key={key}>
              <FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
              <Input
                id={`${id}-${key}`}
                max={type === "date" ? today : undefined}
                maxLength={type === "date" ? undefined : MAX_TEXT}
                onChange={(event) => setSaid({ ...said, [key]: event.target.value })}
                type={type}
                value={said[key]}
              />
            </Field>
          ),
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-why`}>
          {t({
            description:
              "Label of a field: why somebody corrects a training record. An inspector reads the answer.",
            message: "What was wrong? It shows in the file",
          })}
        </FieldLabel>
        <Input
          id={`${id}-why`}
          maxLength={MAX_TEXT}
          onChange={(event) => setWhy(event.target.value)}
          value={why}
        />
      </Field>
    </FactSheet>
  );
}

export function CorrectRecord({
  company,
  record,
  today,
}: {
  company: string;
  record: Correctable;
  today: string;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        aria-label={t({
          description: "A button. Fixes what's wrong in somebody's training record.",
          message: "Correct {name}’s record",
          values: { name: record.name },
        })}
        onClick={() => setIsOpen(true)}
        size="icon-sm"
        variant="ghost"
      >
        <PencilIcon aria-hidden="true" className="text-muted-foreground" />
      </Button>
      {isOpen && (
        <CorrectSheet
          company={company}
          onClose={() => setIsOpen(false)}
          record={record}
          today={today}
        />
      )}
    </>
  );
}
