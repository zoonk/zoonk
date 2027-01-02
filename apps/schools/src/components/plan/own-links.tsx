"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { type PlanLink } from "@zoonk/core/schools/teaching/own-plan";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { ExternalLinkIcon, LinkIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type PlanLinks } from "./use-plan-links";

const MOST_TITLE = 120;

/** An address as people type it, which often leaves out how it starts. Null for what isn't one. */
function readAddress(typed: string): URL | null {
  const text = typed.trim();
  const url = URL.parse(/^https?:\/\//iu.test(text) ? text : `https://${text}`);
  return url?.hostname.includes(".") ? url : null;
}

/** Where it leads, since a title can say anything. */
function showHost(url: string): string {
  return URL.parse(url)?.hostname.replace(/^www\./u, "") ?? url;
}

function LinkRow({ link: { title, url }, onRemove }: { link: PlanLink; onRemove?: () => void }) {
  const t = useExtracted();

  return (
    <ListRow className="relative">
      <ListRowIcon>
        <ExternalLinkIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          <a
            className="focus-visible:after:ring-ring/50 outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-[3px]"
            href={url}
            rel="noreferrer"
            target="_blank"
          >
            {title}
          </a>
        </ListRowTitle>
        {showHost(url) !== title && <ListRowDescription>{showHost(url)}</ListRowDescription>}
      </ListRowContent>
      {onRemove && (
        <Button
          aria-label={t({
            description: "Takes a link off a class plan.",
            message: "Remove {title}",
            values: { title },
          })}
          className="relative"
          edge="end"
          icon={<XIcon aria-hidden="true" />}
          onClick={onRemove}
          size="icon-lg"
          variant="ghost"
        />
      )}
    </ListRow>
  );
}

function AddLinkSheet({
  busy,
  onAdd,
  onClose,
}: {
  busy: boolean;
  onAdd: (link: Pick<PlanLink, "title" | "url">) => void;
  onClose: () => void;
}) {
  const t = useExtracted();
  const [address, setAddress] = useState("");
  const [title, setTitle] = useState("");
  const url = readAddress(address);

  return (
    <FormSheet
      action={t({ description: "Adds a link to a class plan.", message: "Add" })}
      busy={busy}
      canSave={url !== null}
      onClose={onClose}
      onSubmit={() => url && onAdd({ title: title.trim() || showHost(url.href), url: url.href })}
      title={t("Add a link")}
    >
      <TextField
        autoCapitalize="none"
        autoComplete="off"
        inputMode="url"
        label={t({ description: "The web address of a page or a video.", message: "Address" })}
        onChange={setAddress}
        spellCheck={false}
        value={address}
      />
      <TextField
        autoComplete="off"
        label={t({ description: "What a link to a page or a video is called.", message: "Title" })}
        maxLength={MOST_TITLE}
        onChange={setTitle}
        placeholder={url ? showHost(url.href) : undefined}
        value={title}
      />
    </FormSheet>
  );
}

/** What a teacher put beside a step, such as a video. It opens on its own, and never on the class's board. */
export function StepOwnLinks({ links, step }: { links: readonly PlanLink[]; step: number }) {
  const own = links.filter((link) => link.step === step);

  return (
    own.length > 0 && (
      <ListGroup>
        {own.map((link) => (
          <LinkRow key={`${link.url}:${link.title}`} link={link} />
        ))}
      </ListGroup>
    )
  );
}

/** The same, for whoever may change them. */
export function EditOwnLinks({
  changes: { busy, save },
  links,
  step,
}: {
  changes: PlanLinks;
  links: readonly PlanLink[];
  step: number;
}) {
  const t = useExtracted();
  const [isAdding, setIsAdding] = useState(false);
  const own = links.filter((link) => link.step === step);

  return (
    <div className="flex flex-col items-start gap-2">
      {own.length > 0 && (
        <ListGroup className="w-full">
          {own.map((link) => (
            <LinkRow
              key={`${link.url}:${link.title}`}
              link={link}
              onRemove={() => save(links.filter((one) => one !== link))}
            />
          ))}
        </ListGroup>
      )}
      <Button
        disabled={busy}
        edge="start"
        onClick={() => setIsAdding(true)}
        size="lg"
        variant="ghost"
      >
        <LinkIcon aria-hidden="true" data-icon="inline-start" />
        {t("Add a link")}
      </Button>
      {isAdding && (
        <AddLinkSheet
          busy={busy}
          onAdd={(link) => save([...links, { ...link, step }], () => setIsAdding(false))}
          onClose={() => setIsAdding(false)}
        />
      )}
    </div>
  );
}
