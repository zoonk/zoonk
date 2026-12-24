"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { Face } from "@/components/class/face";
import { useRelationName } from "@/components/people/role-name";
import {
  askForAdultAction,
  askNewContactAction,
  chooseLanguageAction,
  passNewContactAction,
  removeOwnContactAction,
} from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { type seeFamily } from "@zoonk/core/schools/families/family-people";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import {
  CircleDashedIcon,
  LanguagesIcon,
  MailIcon,
  PhoneIcon,
  PlusIcon,
  SmartphoneIcon,
  Trash2Icon,
  UserMinusIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { type z } from "zod";
import { CodeBoxes } from "./family-code";

type Family = z.output<typeof seeFamily.output>;

const CONTACT_ICONS = {
  call: PhoneIcon,
  email: MailIcon,
  text: SmartphoneIcon,
  whatsapp: SmartphoneIcon,
} as const;

const RELATIONS = [
  "mother",
  "father",
  "grandmother",
  "grandfather",
  "aunt",
  "uncle",
  "guardian",
] as const;

/** A new phone or address: typed, then proved with the code that arrives there. */
function AddContact({
  onClose,
  personId,
  schoolId,
}: {
  onClose: () => void;
  personId: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const field = useId();
  const [address, setAddress] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<"failed" | "gone" | "tooMany" | "wrong" | null>(null);
  const [isSending, startSending] = useTransition();
  const to = { address, personId, schoolId };

  const ask = () =>
    startSending(async () => {
      const { data } = await safeAsync(() => askNewContactAction(to));

      if (data?.status === "sent") {
        setSentTo(data.sentTo);
        return;
      }

      const words: Partial<Record<string, string>> = {
        cantReach: t("We can’t send a code there yet. Ask the school’s office to add it."),
        tooMany: t("Too many tries today. Try again tomorrow."),
        unreadable: t("Write an email address, or a phone with its area code."),
      };

      showErrorToast(words[data?.status ?? ""] ?? t("That didn’t work. Try again."));
    });

  const pass = (code: string) =>
    startSending(async () => {
      const { data } = await safeAsync(() => passNewContactAction({ ...to, code }));

      if (data?.status === "ready") {
        onClose();
        router.refresh();
      } else if (
        data?.status === "gone" ||
        data?.status === "tooMany" ||
        data?.status === "wrong"
      ) {
        setProblem(data.status);
      } else {
        setProblem("failed");
      }
    });

  return (
    <FormSheet
      action={sentTo ? t("Send a new code") : t("Send me a code")}
      busy={isSending}
      canSave={address.trim() !== ""}
      onClose={onClose}
      onSubmit={ask}
      title={
        sentTo
          ? t("Type the code we sent to {address}", { address: sentTo })
          : t("Add a way to reach you")
      }
    >
      {sentTo ? (
        <CodeBoxes busy={isSending} onTyped={pass} problem={problem} />
      ) : (
        <Field>
          <FieldLabel htmlFor={field}>{t("Email or phone")}</FieldLabel>
          <Input
            autoComplete="email"
            autoFocus
            id={field}
            onChange={(event) => setAddress(event.target.value)}
            value={address}
          />
        </Field>
      )}
    </FormSheet>
  );
}

function AddAdult({ onClose, personId }: { onClose: () => void; personId: string }) {
  const t = useExtracted();
  const nameRelation = useRelationName();
  const [given, family, is] = [useId(), useId(), useId()];
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [relation, setRelation] = useState<string>("grandmother");

  const { change, pending } = useChange({
    tooMany: t("The office still has to answer what you asked before."),
  });

  return (
    <FormSheet
      action={t("Ask the office")}
      busy={pending}
      canSave={givenName.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(() => askForAdultAction({ ask: { familyName, givenName, relation }, personId }), {
          onDone: onClose,
        })
      }
      title={t("Someone else who can pick them up")}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor={given}>{t("First name")}</FieldLabel>
          <Input
            autoFocus
            id={given}
            onChange={(event) => setGivenName(event.target.value)}
            value={givenName}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={family}>{t("Last name")}</FieldLabel>
          <Input
            id={family}
            onChange={(event) => setFamilyName(event.target.value)}
            value={familyName}
          />
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor={is}>{t("Who they are to the child")}</FieldLabel>
        <NativeSelect
          id={is}
          onChange={(event) => setRelation(event.target.value)}
          value={relation}
        >
          {RELATIONS.map((one) => (
            <NativeSelectOption key={one} value={one}>
              {nameRelation(one)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </FormSheet>
  );
}

/** What a family keeps about itself. A new phone counts once it's proved, and a new person once the office says yes. */
export function FamilyDetails({
  family: { adults, asked, contacts, language, schoolId },
  languages,
  personId,
}: {
  family: Family;
  languages: readonly { key: string; name: string }[];
  personId: string;
}) {
  const t = useExtracted();
  const nameRelation = useRelationName();
  const [adding, setAdding] = useState<"adult" | "contact" | null>(null);

  const { change, pending } = useChange({
    lastOne: t("Add another way to reach you first."),
    tooMany: t("The office still has to answer what you asked before."),
  });

  return (
    <>
      <PageSection>
        <PageSectionTitle>{t("How we reach you")}</PageSectionTitle>
        <ListGroup>
          {contacts.map(({ channel, id, isOff, shown }) => {
            const Icon = CONTACT_ICONS[channel];

            return (
              <ListRow className="items-center" key={id}>
                <ListRowIcon>
                  <Icon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle className={isOff ? "line-through" : undefined}>
                    {shown}
                  </ListRowTitle>
                  {isOff && (
                    <ListRowDescription>{t("Messages don’t arrive here")}</ListRowDescription>
                  )}
                </ListRowContent>
                <Button
                  aria-label={t("Remove {name}", { name: shown })}
                  disabled={pending}
                  onClick={() => change(() => removeOwnContactAction({ contactId: id, personId }))}
                  size="icon-lg"
                  variant="ghost"
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </ListRow>
            );
          })}
          <ListRowButton onClick={() => setAdding("contact")}>
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Add an email or phone")}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
          <ListRow className="items-center">
            <ListRowIcon>
              <LanguagesIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <NativeSelect
                aria-label={t("The language we write to you in")}
                disabled={pending}
                onChange={(event) => {
                  const next = event.target.value;
                  change(() => chooseLanguageAction({ language: next, personId }), {
                    onDone: () => showSuccessToast(t("Saved")),
                  });
                }}
                value={language}
              >
                {languages.map(({ key, name }) => (
                  <NativeSelectOption key={key} lang={key} value={key}>
                    {name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </ListRowContent>
          </ListRow>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Who can pick them up")}</PageSectionTitle>
        <ListGroup>
          {adults.map(({ id, initials, isMe, mayPickUp, name, relation }) => (
            <ListRow className="items-center" key={id}>
              <ListRowLeading>
                <Face initials={initials} />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
                <ListRowDescription>
                  {[
                    isMe
                      ? t({ description: "Beside the reader's own name.", message: "You" })
                      : nameRelation(relation),
                    !mayPickUp && t("Can’t pick them up"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </ListRowDescription>
              </ListRowContent>
              {!isMe && !asked.some((one) => one.what === "remove" && one.name === name) && (
                <Button
                  aria-label={t("Ask to remove {name}", { name })}
                  disabled={pending}
                  onClick={() =>
                    change(() => askForAdultAction({ ask: { adultId: id }, personId }))
                  }
                  size="icon-lg"
                  variant="ghost"
                >
                  <UserMinusIcon aria-hidden="true" />
                </Button>
              )}
            </ListRow>
          ))}
          {asked.map(({ id, name, relation, what }) => (
            <ListRow className="items-center" key={id}>
              <ListRowIcon>
                <CircleDashedIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {what === "remove" ? t("Remove {name}", { name }) : name}
                </ListRowTitle>
                <ListRowDescription>
                  {[what === "add" && nameRelation(relation), t("Waiting for the office")]
                    .filter(Boolean)
                    .join(" · ")}
                </ListRowDescription>
              </ListRowContent>
              <ListRowTrailing>
                <Button
                  disabled={pending}
                  onClick={() => change(() => askForAdultAction({ ask: { forget: id }, personId }))}
                  size="sm"
                  variant="ghost"
                >
                  {t("Undo")}
                </Button>
              </ListRowTrailing>
            </ListRow>
          ))}
          <ListRowButton onClick={() => setAdding("adult")}>
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Add someone")}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        </ListGroup>
      </PageSection>
      {adding === "contact" && (
        <AddContact onClose={() => setAdding(null)} personId={personId} schoolId={schoolId} />
      )}
      {adding === "adult" && <AddAdult onClose={() => setAdding(null)} personId={personId} />}
    </>
  );
}
