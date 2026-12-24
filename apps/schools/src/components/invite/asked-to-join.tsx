"use client";

import { FormSheet } from "@/components/people/form-sheet";
import { useRoleName } from "@/components/people/role-name";
import { type ClassChoice } from "@/components/roles/give-role";
import { useRoleProblems } from "@/components/roles/use-role-problems";
import { closeJoinAskAction, inviteWhoAskedAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { type WhoAsked } from "@zoonk/core/schools/invitations/get-join-asks";
import { type RoleReach } from "@zoonk/core/schools/roles/role-list";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

export type JobChoice = { name: string | null; reach: RoleReach; role: string };

const FIRST_JOB = "teacher";
const NEW = "new";

function ClassField({
  classes,
  classId,
  onPick,
}: {
  classes: readonly ClassChoice[];
  classId: string;
  onPick: (classId: string) => void;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("Which class?")}</FieldLabel>
      <NativeSelect id={id} onChange={(event) => onPick(event.target.value)} value={classId}>
        {classes.map((one) => (
          <NativeSelectOption key={one.id} value={one.id}>
            {one.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

function WhoField({
  alike,
  onPick,
  sayJob,
  who,
}: {
  alike: WhoAsked["alike"];
  onPick: (who: string) => void;
  sayJob: (one: WhoAsked["alike"][number]) => string;
  who: string | null;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {t({
          description: "Somebody asked to join a school with the same name as someone on its list.",
          message: "Is this someone on your list?",
        })}
      </FieldLabel>
      <NativeSelect id={id} onChange={(event) => onPick(event.target.value)} value={who ?? ""}>
        <NativeSelectOption disabled value="">
          {t({ description: "Nothing is picked yet in a list.", message: "Choose" })}
        </NativeSelectOption>
        {alike.map((one) => (
          <NativeSelectOption key={one.personId} value={one.personId}>
            {[one.name, sayJob(one), one.email].filter(Boolean).join(", ")}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value={NEW}>
          {t({ description: "Nobody on the school's list.", message: "No, someone new" })}
        </NativeSelectOption>
      </NativeSelect>
    </Field>
  );
}

/** Who they are and where the invitation goes are the account's own. What's left is their job. */
function InviteSheet({
  ask,
  classes,
  jobs,
  onClose,
  schoolId,
}: {
  ask: WhoAsked;
  classes: readonly ClassChoice[];
  jobs: readonly JobChoice[];
  onClose: () => void;
  schoolId: string;
}) {
  const t = useExtracted();
  const id = useId();
  const nameRole = useRoleName();
  const why = useRoleProblems();
  const { change, pending } = useChange();
  const first = jobs.find(({ role }) => role === FIRST_JOB) ?? jobs[0];
  const [role, setRole] = useState(first?.role ?? "");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const isForClass = jobs.find((job) => job.role === role)?.reach === "classes";
  const { alike, email, known, name } = ask;
  // An address the school wrote down says who it is. A name is only what somebody typed.
  const [who, setWho] = useState(known?.personId ?? (alike.length > 0 ? null : NEW));

  const sayJob = ({ classNames, roles }: WhoAsked["alike"][number]) =>
    [...roles.map((job) => job.name ?? nameRole(job.role)), ...classNames].join(" · ");

  const send = () =>
    change(
      () =>
        inviteWhoAskedAction({
          as:
            who === null || who === NEW
              ? { classId: isForClass ? classId : null, role }
              : { personId: who },
          askId: ask.id,
          schoolId,
          seen: { email, name },
        }),
      {
        onDone: ({ sent }) => {
          onClose();

          if (sent) {
            showSuccessToast(t("Invitation sent to {email}", { email }));
          } else {
            showErrorToast(t("We couldn’t email {names}. Try again.", { names: name }));
          }
        },
        why: {
          ...why,
          answered: t({
            description: "Another person already invited or turned down who asked to join.",
            message: "Someone answered this already.",
          }),
          changed: t({
            description:
              "Somebody who asked to join a school changed their name or email meanwhile.",
            message: "Their name or email changed. Look again.",
          }),
        },
      },
    );

  return (
    <FormSheet
      action={t({ description: "[button] Emails an invitation to one person.", message: "Invite" })}
      busy={pending}
      canSave={who !== null && (who !== NEW || (role !== "" && (!isForClass || classId !== "")))}
      onClose={onClose}
      onSave={send}
      open
      title={ask.name}
    >
      <p className="text-muted-foreground text-sm wrap-anywhere">{ask.email}</p>
      {known && <p className="text-base">{sayJob(known)}</p>}
      {!known && alike.length > 0 && (
        <WhoField alike={alike} onPick={setWho} sayJob={sayJob} who={who} />
      )}
      {who === NEW && (
        <Field>
          <FieldLabel htmlFor={`${id}-job`}>
            {t({ description: "Over someone's jobs at a school.", message: "Works here as" })}
          </FieldLabel>
          <NativeSelect
            id={`${id}-job`}
            onChange={(event) => setRole(event.target.value)}
            value={role}
          >
            {jobs.map((job) => (
              <NativeSelectOption key={job.role} value={job.role}>
                {job.name ?? nameRole(job.role)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {who === NEW && isForClass && (
        <ClassField classes={classes} classId={classId} onPick={setClassId} />
      )}
    </FormSheet>
  );
}

/** Whoever says they work here. Whoever runs the school knows if they do, and we don't. */
export function AskedToJoin({
  askedId,
  asks,
  classes,
  jobs,
  schoolId,
}: {
  /** Whose invitation opens with the page. */
  askedId: string | undefined;
  asks: readonly WhoAsked[];
  classes: readonly ClassChoice[];
  jobs: readonly JobChoice[];
  schoolId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [openId, setOpenId] = useState(askedId);
  const opened = asks.find(({ id }) => id === openId);

  const turnDown = ({ id: askId, name }: WhoAsked) =>
    change(() => closeJoinAskAction({ askId, isClosed: true, schoolId }), {
      onDone: () =>
        showSuccessToast(
          t({
            description: "Somebody who asked to join a school was turned down.",
            message: "{name} is off the list",
            values: { name },
          }),
          {
            label: t("Undo"),
            onClick: () => change(() => closeJoinAskAction({ askId, isClosed: false, schoolId })),
          },
        ),
    });

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "People who say they work at this school.", message: "Asked to join" })}
      </PageSectionTitle>
      <ListGroup>
        {asks.map((ask) => (
          <ListRow className="flex-wrap items-center gap-y-0 pb-3 sm:pb-0" key={ask.id}>
            <ListRowContent className="basis-52 py-2.5">
              <ListRowTitle>{ask.name}</ListRowTitle>
              <ListRowDescription className="wrap-anywhere">{ask.email}</ListRowDescription>
            </ListRowContent>
            <span className="flex gap-2">
              <Button
                className="max-sm:-ms-3"
                disabled={pending}
                onClick={() => turnDown(ask)}
                type="button"
                variant="ghost"
              >
                {t({
                  description: "[button] About somebody who says they work at this school.",
                  message: "Doesn’t work here",
                })}
              </Button>
              <Button
                aria-haspopup="dialog"
                aria-label={t("Invite {name}", { name: ask.name })}
                onClick={() => setOpenId(ask.id)}
                type="button"
                variant="outline"
              >
                {t({
                  description: "[button] Emails an invitation to one person.",
                  message: "Invite",
                })}
              </Button>
            </span>
          </ListRow>
        ))}
      </ListGroup>
      {opened && (
        <InviteSheet
          ask={opened}
          classes={classes}
          jobs={jobs}
          key={opened.id}
          onClose={() => setOpenId(undefined)}
          schoolId={schoolId}
        />
      )}
    </PageSection>
  );
}
