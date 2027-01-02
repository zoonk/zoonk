"use client";

import { useRelationName } from "@/components/people/role-name";
import {
  askForAdultAction,
  chooseLanguageAction,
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
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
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
import { useState } from "react";
import { type z } from "zod";
import { AddAdult, AddContact } from "./add-to-family";
import { WhatWeKnow } from "./what-we-know";

type Family = z.output<typeof seeFamily.output>;

const CONTACT_ICONS = {
  call: PhoneIcon,
  email: MailIcon,
  text: SmartphoneIcon,
  whatsapp: SmartphoneIcon,
} as const;

function ContactRow({
  contact: { channel, isOff, shown },
  disabled,
  onRemove,
}: {
  contact: Family["contacts"][number];
  disabled: boolean;
  onRemove: () => void;
}) {
  const t = useExtracted();
  const Icon = CONTACT_ICONS[channel];

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className={isOff ? "line-through" : undefined}>{shown}</ListRowTitle>
        {isOff && <ListRowDescription>{t("Messages don’t arrive here")}</ListRowDescription>}
      </ListRowContent>
      <Button
        aria-label={t("Remove {name}", { name: shown })}
        disabled={disabled}
        edge="end"
        onClick={onRemove}
        size="icon-lg"
        variant="ghost"
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
    </ListRow>
  );
}

/** Where the school writes to this person, and in which language. */
function HowWeReachYou({
  family: { contacts, language },
  languages,
  onAdd,
  personId,
}: {
  family: Family;
  languages: readonly { key: string; name: string }[];
  onAdd: () => void;
  personId: string;
}) {
  const t = useExtracted();

  const { change, pending } = useChange({
    lastOne: t("Add another way to reach you first."),
    studentEmail: t("That’s your child’s own email. Write yours."),
    tellingThem: t("Try again in a minute. We’re telling this one about the new one first."),
  });

  return (
    <PageSection>
      <PageSectionTitle>{t("How we reach you")}</PageSectionTitle>
      <ListGroup>
        {contacts.map((contact) => (
          <ContactRow
            contact={contact}
            disabled={pending}
            key={contact.id}
            onRemove={() =>
              change(() => removeOwnContactAction({ contactId: contact.id, personId }))
            }
          />
        ))}
        <ListRowButton onClick={onAdd}>
          <ListRowIcon>
            <PlusIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Add an email or phone")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
        <SelectRow
          icon={<LanguagesIcon aria-hidden="true" />}
          label={t({
            description:
              "[language-label] Names the choice of the language a school writes to a family in.",
            message: "Language",
          })}
          onChange={(next) =>
            change(() => chooseLanguageAction({ language: next, personId }), {
              onDone: () =>
                showSuccessToast(
                  t({
                    description: "[item-status] What someone just changed was saved.",
                    message: "Saved",
                  }),
                ),
            })
          }
          pending={pending}
          shown={languages.find(({ key }) => key === language)?.name ?? language}
          value={language}
        >
          {languages.map(({ key, name }) => (
            <NativeSelectOption key={key} lang={key} value={key}>
              {name}
            </NativeSelectOption>
          ))}
        </SelectRow>
      </ListGroup>
    </PageSection>
  );
}

/** The child's adults, and what the office still has to answer. */
function WhoPicksUp({
  family: { adults, asked },
  onAdd,
  personId,
}: {
  family: Family;
  onAdd: () => void;
  personId: string;
}) {
  const t = useExtracted();
  const nameRelation = useRelationName();

  const { change, pending } = useChange({
    tooMany: t("The office still has to answer what you asked before."),
  });

  // A list the school brought says who the parents are, and never who picks up.
  const isSaid = adults.some(({ mayPickUp }) => mayPickUp);

  return (
    <PageSection>
      <PageSectionTitle>{t("Who can pick them up")}</PageSectionTitle>
      <ListGroup>
        {adults.map(({ id, isMe, mayPickUp, name, relation }) => (
          <ListRow className="items-center" key={id}>
            <ListRowLeading>
              <PersonFace isNamed person={{ id, name }} size={44} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
              <ListRowDescription>
                <FactSegments
                  facts={[
                    isMe ? t("This is you") : nameRelation(relation),
                    !mayPickUp &&
                      (isSaid ? t("Can’t pick them up") : t("The office hasn’t said yet")),
                  ]}
                />
              </ListRowDescription>
            </ListRowContent>
            {!isMe && !asked.some((one) => one.what === "remove" && one.name === name) && (
              <Button
                aria-label={t("Ask to remove {name}", { name })}
                disabled={pending}
                edge="end"
                onClick={() => change(() => askForAdultAction({ ask: { adultId: id }, personId }))}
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
            <ListRowLeading className="w-11">
              <ListRowIcon>
                <CircleDashedIcon aria-hidden="true" />
              </ListRowIcon>
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{what === "remove" ? t("Remove {name}", { name }) : name}</ListRowTitle>
              <ListRowDescription>
                <FactSegments
                  facts={[what === "add" && nameRelation(relation), t("Waiting for the office")]}
                />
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
        <ListRowButton onClick={onAdd}>
          <ListRowLeading className="w-11">
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{t("Add someone")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
    </PageSection>
  );
}

/** What a family keeps about itself. A new phone counts once it's proved, and a new person once the office says yes. */
export function FamilyDetails({
  family,
  languages,
  personId,
}: {
  family: Family;
  languages: readonly { key: string; name: string }[];
  personId: string;
}) {
  const [adding, setAdding] = useState<"adult" | "contact" | null>(null);

  return (
    <>
      <WhoPicksUp family={family} onAdd={() => setAdding("adult")} personId={personId} />
      <WhatWeKnow family={family} personId={personId} />
      <HowWeReachYou
        family={family}
        languages={languages}
        onAdd={() => setAdding("contact")}
        personId={personId}
      />
      {adding === "contact" && <AddContact onClose={() => setAdding(null)} personId={personId} />}
      {adding === "adult" && <AddAdult onClose={() => setAdding(null)} personId={personId} />}
    </>
  );
}
