"use client";

import { SortableGrip, SortableList } from "@zoonk/learn/_components/sortable-list";
import { Button } from "@zoonk/ui/components/button";
import { FieldError } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { SOCIAL_ICONS } from "@zoonk/ui/components/social-icons";
import { type readSocialLink } from "@zoonk/utils/social-link";
import { getSocialNetwork } from "@zoonk/utils/social-networks";
import { LinkIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { toShownAddress } from "../jobs/web-address";
import { AFTER_REMOVAL, useRemoval } from "../use-removal";

const MAX_ADDRESS = 2000;

function nameOf(link: string): string {
  return getSocialNetwork(link)?.label ?? toShownAddress(link);
}

function LinkRow({
  canMove,
  link,
  onRemove,
}: {
  canMove: boolean;
  link: string;
  onRemove: (event: React.MouseEvent) => void;
}) {
  const t = useExtracted();
  const network = getSocialNetwork(link);
  const Icon = network ? SOCIAL_ICONS[network.name] : LinkIcon;
  const name = nameOf(link);

  return (
    <div className="flex min-h-11 items-center gap-1.5 pointer-fine:min-h-9">
      {canMove && <SortableGrip label={t("Move “{title}”", { title: name })} />}
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="ms-1.5 min-w-0 flex-1 truncate text-sm">{toShownAddress(link)}</span>
      <Button
        {...AFTER_REMOVAL}
        aria-label={t("Remove {name}", { name })}
        className="shrink-0"
        edge="end"
        onClick={onRemove}
        size="icon"
        type="button"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

type Problem = Exclude<ReturnType<typeof readSocialLink>["status"], "ready"> | "taken";

/**
 * The company's pages on social networks, in the order its page shows them. The address says which
 * network each is on.
 */
export function LinksField({
  children,
  links,
  onChange,
  onRead,
  onType,
  problem,
  typed,
}: {
  /** What someone else did to them meanwhile. */
  children?: React.ReactNode;
  links: readonly string[];
  onChange: (links: string[]) => void;
  /** Adds an address, or says what's wrong with it. */
  onRead: (address: string) => void;
  onType: (typed: string) => void;
  problem: { label: string; status: Problem } | null;
  typed: string;
}) {
  const t = useExtracted();
  const id = useId();
  const problemId = `${id}-problem`;
  const { list, note, remove } = useRemoval();
  const title = t("Social links");

  const words = problem && {
    noPage: t("That’s {network}’s own page. Add the address of yours.", { network: problem.label }),
    taken: t("You already have {network}. Remove it first.", { network: problem.label }),
    unknown: t("Add a page on a social network, such as LinkedIn or Instagram."),
  };

  return (
    <div className="flex flex-col gap-2" ref={list}>
      {note}
      <Label htmlFor={id}>{title}</Label>
      {links.length > 0 && (
        <SortableList
          items={links.map((link) => ({ id: link, label: nameOf(link) }))}
          label={title}
          onReorder={onChange}
          renderItem={({ id: link }, index) => (
            <LinkRow
              canMove={links.length > 1}
              link={link}
              onRemove={(event) =>
                remove({
                  event,
                  index,
                  name: nameOf(link),
                  onRemove: () => onChange(links.filter((other) => other !== link)),
                })
              }
            />
          )}
          variant="rows"
        />
      )}
      <div className="flex gap-2">
        <Input
          {...AFTER_REMOVAL}
          aria-describedby={problem ? problemId : undefined}
          aria-invalid={problem ? true : undefined}
          autoCapitalize="none"
          autoComplete="off"
          className="flex-1"
          id={id}
          inputMode="url"
          maxLength={MAX_ADDRESS}
          onChange={(event) => onType(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing && typed.trim()) {
              event.preventDefault();
              onRead(typed);
            }
          }}
          onPaste={(event) => {
            if (typed === "") {
              event.preventDefault();
              onRead(event.clipboardData.getData("text"));
            }
          }}
          placeholder="linkedin.com/company/example"
          spellCheck={false}
          value={typed}
        />
        <Button
          disabled={!typed.trim()}
          onClick={() => onRead(typed)}
          type="button"
          variant="outline"
        >
          {t({ description: "Adds a link to a company's page.", message: "Add" })}
        </Button>
      </div>
      {problem && words && <FieldError id={problemId}>{words[problem.status]}</FieldError>}
      {children}
    </div>
  );
}

export type LinkProblem = NonNullable<React.ComponentProps<typeof LinksField>["problem"]>;
