"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { PAGE_ROW_LIMITS, PAGE_TEXT_LIMITS } from "@zoonk/core/people/profile/page-limits";
import {
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@zoonk/ui/components/input-group";
import { Textarea } from "@zoonk/ui/components/textarea";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { LinkIcon } from "@zoonk/ui/patterns/person-page/social-links";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { toContact } from "./contact-value";
import { EditSheet, LabeledField } from "./edit-sheet";
import { removePageRowAction, savePageDetailsAction, savePageLinkAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { RowSwitch } from "./row-switch";
import { SwitchRow } from "./switch-row";
import { toAddressLabel, toWebAddress } from "./to-web-address";
import { useShowPlace } from "./use-show-place";

type Link = OwnPage["links"][number];

function LinkRow({ link }: { link: Link }) {
  const t = useExtracted();
  const { save } = usePageSave();
  const label = toAddressLabel(link.url);

  return (
    <li className="flex min-h-11 items-center gap-3">
      <LinkIcon address={link.url} className="text-muted-foreground" />
      <span className="min-w-0 flex-1 py-2.5 text-sm leading-5 font-medium wrap-anywhere">
        {label}
      </span>
      <RowSwitch id={link.id} isShown={link.isShown} label={label} section="links" />
      <Button
        aria-label={t({
          description: "Takes one web address off somebody's page. {name} is the address.",
          message: "Remove {name}",
          values: { name: label },
        })}
        className="text-muted-foreground"
        edge="end"
        onClick={() =>
          save({
            action: () => removePageRowAction({ id: link.id, section: "links" }),
            edit: (page) => ({ ...page, links: page.links.filter(({ id }) => id !== link.id) }),
          })
        }
        size="icon"
        type="button"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </li>
  );
}

/** Their other addresses. Each is saved as it's added, so one never waits for the rest of the sheet. */
function LinksField() {
  const t = useExtracted();
  const { page } = useOwnPage();
  const [typed, setTyped] = useState("");
  const url = toWebAddress(typed);
  const { isPending, save } = usePageSave();

  const add = () => {
    if (!url || isPending) {
      return;
    }

    save({
      action: () => savePageLinkAction({ isNew: true, row: { id: crypto.randomUUID(), url } }),
      onSaved: () => setTyped(""),
      typed: [url],
    });
  };

  return (
    <LabeledField
      value={url}
      label={t({ description: "Over somebody's other web addresses.", message: "Links" })}
    >
      {(field) => (
        <>
          {page.links.length > 0 && (
            <ul className="divided-rows flex flex-col">
              {page.links.map((link) => (
                <LinkRow key={link.id} link={link} />
              ))}
            </ul>
          )}
          {page.links.length < PAGE_ROW_LIMITS.links && (
            <InputGroup>
              <InputGroupInput
                autoCapitalize="none"
                autoComplete="off"
                {...field}
                inputMode="url"
                maxLength={PAGE_TEXT_LIMITS.url}
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && typed.trim()) {
                    event.preventDefault();
                    add();
                  }
                }}
                placeholder="linkedin.com/in/…"
                value={typed}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton busy={isPending} disabled={!url} onClick={add} variant="outline">
                  {t("Add")}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          )}
        </>
      )}
    </LabeledField>
  );
}

/** What's at the top of one's own page. */
export function DetailsSheet({ onClose, onPhoto }: { onClose: () => void; onPhoto: () => void }) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const [line, setLine] = useState(page.line ?? "");
  const [place, setPlace] = useState(page.place ?? "");
  const [contact, setContact] = useState(page.contact ?? "");
  const contactValue = toContact(contact);
  const showPlace = useShowPlace({ typed: [page.place] });
  const { isPending, save } = usePageSave();

  const nameLabel = t({
    description: "Opens the settings where somebody changes both.",
    message: "Name and username",
  });

  return (
    <EditSheet
      isBusy={isPending}
      isReady={contactValue !== null}
      startsTyping={false}
      onClose={onClose}
      onSave={() =>
        save({
          action: () =>
            savePageDetailsAction({
              contact: contactValue ?? undefined,
              line: line.trim(),
              place: place.trim(),
            }),
          onSaved: onClose,
          typed: [line.trim(), place.trim(), contactValue],
        })
      }
      title={t({
        description: "Over what's at the top of one's own page.",
        message: "Edit your page",
      })}
    >
      <div className="flex items-center gap-4">
        <PersonPhoto
          className="size-16"
          name={page.name}
          photo={page.photoState === "needsUpload" ? null : page.photoUrl}
        />
        <Button onClick={onPhoto} type="button" variant="outline">
          {page.photoState === "needsUpload"
            ? t({ description: "Opens the pictures on the device.", message: "Choose a photo" })
            : t({ description: "Changes one's own photo.", message: "Change photo" })}
        </Button>
      </div>
      <ListRowLink className="-my-2" href="/profile">
        <ListRowContent>
          <ListRowTitle className="text-base wrap-anywhere">{page.name || nameLabel}</ListRowTitle>
          {page.username && (
            <ListRowDescription className="wrap-anywhere">{`@${page.username}`}</ListRowDescription>
          )}
        </ListRowContent>
      </ListRowLink>
      <LabeledField
        value={line}
        label={t({
          description: "The field for what somebody says about themselves.",
          message: "A line about you",
        })}
      >
        {(field) => (
          <Textarea
            className="min-h-16"
            {...field}
            maxLength={PAGE_TEXT_LIMITS.line}
            onChange={(event) => setLine(event.target.value)}
            value={line}
          />
        )}
      </LabeledField>
      <div className="flex flex-col gap-1">
        <LabeledField
          value={place}
          label={t({ description: "The field for somebody's city.", message: "Where you live" })}
        >
          {(field) => (
            <Input
              autoComplete="off"
              {...field}
              maxLength={PAGE_TEXT_LIMITS.place}
              onChange={(event) => setPlace(event.target.value)}
              placeholder={t({
                description: "In the empty field for somebody's city.",
                message: "City, country",
              })}
              value={place}
            />
          )}
        </LabeledField>
        {page.place && (
          <SwitchRow
            isOn={page.showsPlace}
            label={t({
              description: "A switch: whether others see this on somebody's page.",
              message: "On your page",
            })}
            onChange={showPlace}
          />
        )}
      </div>
      <LinksField />
      {page.addresses?.siteState === "ready" && (
        <LabeledField
          isInvalid={contactValue === null}
          value={contactValue}
          label={t({
            description:
              "The field for how people reach somebody, from the button on their own site.",
            message: "Contact",
          })}
        >
          {(field) => (
            <Input
              autoCapitalize="none"
              autoComplete="email"
              {...field}
              inputMode="email"
              maxLength={PAGE_TEXT_LIMITS.contact}
              onChange={(event) => setContact(event.target.value)}
              placeholder={t({
                description: "In the empty field for how people reach somebody.",
                message: "Email or web address",
              })}
              value={contact}
            />
          )}
        </LabeledField>
      )}
    </EditSheet>
  );
}
