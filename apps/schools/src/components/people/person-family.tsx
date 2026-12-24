"use client";

import { FormSheet } from "@/components/app/form-sheet";
import {
  addGuardianAction,
  changeCustodyAction,
  openCustodyAction,
  removeGuardianAction,
} from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type seeCustody } from "@zoonk/core/schools/people/family";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { safeAsync } from "@zoonk/utils/error";
import { LockIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useOptimistic, useState, useTransition } from "react";
import { type z } from "zod";
import { useSecondStep } from "../second-step/second-step-provider";
import { type SeenContacts } from "./contact-rows";
import { useRelationName } from "./role-name";
import { usePersonReasons } from "./use-person-reasons";

type Custody = z.output<typeof seeCustody.output>[number];

/**
 * Each switch saves by itself, since a judge's order can't wait for someone to find a Save button. One that
 * isn't saved goes back, so it never shows a right nobody gave or took away.
 */
function CustodyRows({
  adult,
  onChanged,
  personId,
}: {
  adult: Custody;
  onChanged: (adult: Custody | null) => void;
  personId: string;
}) {
  const t = useExtracted();
  const toRelation = useRelationName();
  const { change, pending } = useChange(usePersonReasons());
  const [shown, show] = useOptimistic(adult);
  const { id: adultId, name } = adult;

  const set = (changes: Partial<Custody>) => {
    const next = { ...adult, ...changes };

    change(
      () =>
        changeCustodyAction({
          adultId,
          getsMessages: next.getsMessages,
          mayPickUp: next.mayPickUp,
          maySee: next.maySee,
          personId,
          relation: next.relation,
        }),
      { onDone: () => onChanged(next), show: () => show(next) },
    );
  };

  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">{[name, toRelation(adult.relation)].join(" · ")}</h3>
      <ListGroup>
        <SwitchSettingRow
          checked={shown.maySee}
          disabled={pending}
          label={t("Can see the child’s school life")}
          onCheckedChange={(maySee) => set({ maySee, ...(!maySee && { getsMessages: false }) })}
        />
        <SwitchSettingRow
          checked={shown.getsMessages}
          disabled={pending || !shown.maySee}
          label={t("Gets messages")}
          onCheckedChange={(getsMessages) => set({ getsMessages })}
        />
        <SwitchSettingRow
          checked={shown.mayPickUp}
          disabled={pending}
          label={t("Can pick up")}
          onCheckedChange={(mayPickUp) => set({ mayPickUp })}
        />
      </ListGroup>
      <Button
        className="self-start"
        disabled={pending}
        edge="start"
        onClick={() =>
          change(() => removeGuardianAction({ adultId, personId }), {
            onDone: () => onChanged(null),
          })
        }
        size="sm"
        variant="ghost"
      >
        {t({
          description:
            "[company-content] Takes an adult off a child's family. The adult stays in the school's records.",
          message: "Take off this family",
        })}
      </Button>
    </div>
  );
}

function AddAdult({
  onClose,
  open,
  personId,
}: {
  onClose: () => void;
  open: boolean;
  personId: string;
}) {
  const t = useExtracted();
  const id = useId();
  const { change, pending } = useChange(usePersonReasons());
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [relation, setRelation] = useState("");

  return (
    <FormSheet
      action={t("Add")}
      busy={pending}
      canSave={givenName.trim() !== "" && relation.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            addGuardianAction({
              adult: { familyName: familyName.trim() || null, givenName },
              getsMessages: true,
              mayPickUp: false,
              maySee: true,
              personId,
              relation: relation.trim(),
            }),
          {
            onDone: () => {
              setGivenName("");
              setFamilyName("");
              setRelation("");
              onClose();
            },
          },
        )
      }
      open={open}
      title={t("Add an adult")}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-given`}>{t("First name")}</FieldLabel>
        <Input
          autoComplete="off"
          id={`${id}-given`}
          onChange={(event) => setGivenName(event.target.value)}
          required
          value={givenName}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-family`}>{t("Last name")}</FieldLabel>
        <Input
          autoComplete="off"
          id={`${id}-family`}
          onChange={(event) => setFamilyName(event.target.value)}
          value={familyName}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-relation`}>{t("Who they are to the child")}</FieldLabel>
        <Input
          autoComplete="off"
          id={`${id}-relation`}
          onChange={(event) => setRelation(event.target.value)}
          placeholder={t({
            description: "An example of who an adult is to a child, in an empty box.",
            message: "Grandmother",
          })}
          required
          value={relation}
        />
      </Field>
    </FormSheet>
  );
}

/**
 * Who takes care of a student. What each adult may do opens on a press, because it's private: few may read
 * it and each reading is written down.
 */
export function PersonFamily({
  adults,
  canChange,
  personId,
}: {
  adults: SeenContacts["adults"];
  canChange: boolean;
  personId: string;
}) {
  const t = useExtracted();
  const toRelation = useRelationName();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [custody, setCustody] = useState<Custody[] | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isOpening, startOpening] = useTransition();

  function open() {
    startOpening(async () => {
      const { data } = await safeAsync(() => withSecondStep(() => openCustodyAction(personId)));

      if (data?.status === "ready") {
        setCustody(data.data);
      } else if (data?.status !== "secondStepNeeded") {
        onFailed();
      }
    });
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Family")}</PageSectionTitle>
      {adults.length > 0 && (
        <ListGroup>
          {adults.map(({ contacts, id, name, relation }) => {
            const first = contacts.find(({ isStopped }) => !isStopped);

            return (
              <ListRowLink href={`/people/${id}`} key={id}>
                <ListRowLeading>
                  <PersonAvatar person={{ name }} size="default" />
                </ListRowLeading>
                <ListRowContent className="py-2.5">
                  <ListRowTitle>{name}</ListRowTitle>
                  <ListRowDescription>
                    {[toRelation(relation), first?.shown].filter(Boolean).join(" · ")}
                  </ListRowDescription>
                </ListRowContent>
              </ListRowLink>
            );
          })}
        </ListGroup>
      )}
      {custody && (
        <div className="flex flex-col gap-6 py-3">
          {custody.map((adult) => (
            <CustodyRows
              adult={adult}
              key={adult.id}
              onChanged={(next) =>
                setCustody((before) =>
                  (before ?? []).flatMap((one) => {
                    if (one.id !== adult.id) {
                      return [one];
                    }

                    return next ? [next] : [];
                  }),
                )
              }
              personId={personId}
            />
          ))}
        </div>
      )}
      {canChange && (
        <div className="flex flex-wrap gap-2">
          {adults.length > 0 && !custody && (
            <Button
              busy={isOpening}
              icon={<LockIcon aria-hidden="true" />}
              onClick={open}
              variant="outline"
            >
              {t("What each one can do")}
            </Button>
          )}
          <Button
            icon={<PlusIcon aria-hidden="true" />}
            onClick={() => setIsAdding(true)}
            variant="outline"
          >
            {t("Add an adult")}
          </Button>
        </div>
      )}
      <AddAdult onClose={() => setIsAdding(false)} open={isAdding} personId={personId} />
    </PageSection>
  );
}
