"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { addContactAction, stopContactAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type seeContacts } from "@zoonk/core/schools/people/family";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { MailIcon, PhoneIcon, PlusIcon, SmartphoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { LanguageField } from "./language-field";
import { usePersonReasons } from "./use-person-reasons";

export type SeenContacts = z.output<typeof seeContacts.output>;
type Contact = SeenContacts["own"][number];

const ICONS = { call: PhoneIcon, email: MailIcon, text: SmartphoneIcon, whatsapp: SmartphoneIcon };

export function AddContact({
  onClose,
  open = true,
  personId,
}: {
  onClose: () => void;
  open?: boolean;
  personId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange(usePersonReasons());
  const [address, setAddress] = useState("");
  const [language, setLanguage] = useState<string>(locale);

  return (
    <FormSheet
      busy={pending}
      canSave={address.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(() => addContactAction({ address, language, personId }), {
          onDone: () => {
            setAddress("");
            onClose();
          },
        })
      }
      open={open}
      title={t("Add a phone or email")}
    >
      <TextField
        autoComplete="off"
        label={t("Phone or email")}
        onChange={setAddress}
        required
        value={address}
      />
      <LanguageField onChange={setLanguage} value={language} />
    </FormSheet>
  );
}

/** How to reach someone. One that's stopped stays in sight, so nobody adds it again by mistake. */
export function ContactRows({
  canChange,
  contacts,
  personId,
}: {
  canChange: boolean;
  contacts: Contact[];
  personId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange(usePersonReasons());
  const [isOpen, setIsOpen] = useState(false);
  const names = new Intl.DisplayNames(locale, { type: "language" });

  return (
    <div className="flex flex-col items-start gap-2">
      {contacts.length > 0 && (
        <ListGroup className="w-full">
          {contacts.map(({ channel, id, isStopped, language, shown }) => {
            const Icon = ICONS[channel];

            return (
              <ListRow className="items-center" key={id}>
                <ListRowIcon>
                  <Icon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle
                    className={isStopped ? "text-muted-foreground line-through" : undefined}
                  >
                    {shown}
                  </ListRowTitle>
                </ListRowContent>
                {!isStopped && (
                  <span className="text-muted-foreground text-sm">{names.of(language)}</span>
                )}
                {canChange && (
                  <Button
                    aria-label={
                      isStopped
                        ? t("Use {address} again", { address: shown })
                        : t("Stop using {address}", { address: shown })
                    }
                    disabled={pending}
                    edge="end"
                    onClick={() =>
                      change(() =>
                        stopContactAction({ contactId: id, isStopped: !isStopped, personId }),
                      )
                    }
                    size="sm"
                    variant="ghost"
                  >
                    {isStopped
                      ? t({
                          description: "Goes back to using a phone or email that was stopped.",
                          message: "Use again",
                        })
                      : t({
                          description: "Nothing more is sent to this phone or email.",
                          message: "Stop",
                        })}
                  </Button>
                )}
              </ListRow>
            );
          })}
        </ListGroup>
      )}
      {canChange && (
        <Button
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => setIsOpen(true)}
          size="sm"
          variant="ghost"
        >
          {t("Phone or email")}
        </Button>
      )}
      <AddContact onClose={() => setIsOpen(false)} open={isOpen} personId={personId} />
    </div>
  );
}
