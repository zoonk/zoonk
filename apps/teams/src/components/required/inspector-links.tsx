"use client";

import { useChange } from "@/components/use-change";
import { makeInspectorLinkAction, stopInspectorLinkAction } from "@/lib/actions/required-actions";
import { type ShownProof } from "@/lib/shown-proof";
import { type listInspectorLinks } from "@zoonk/core/teams/proof/inspector";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";

type Link = z.output<typeof listInspectorLinks.output>[number];

const DAYS = 7;

/** What a link shows, so nobody stops the wrong one: the training, the team and the year somebody picked. */
function useShownWords(): (shows: Link["shows"]) => string {
  const t = useExtracted();

  return ({ from, team, training }) =>
    [
      training ??
        t({
          description:
            "Shows the records of every training people have to take, by law or by the company's own rule.",
          message: "Everything required",
        }),
      team,
      from?.slice(0, "2027".length),
    ]
      .filter(Boolean)
      .join(" · ");
}

function LinkRow({ company, link }: { company: string; link: Link }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { change, pending } = useChange();
  const toWords = useShownWords();
  const { endsAt, id, isOpen, openedBy, shows } = link;
  const what = toWords(shows);

  const until = isOpen
    ? t({
        description: "A link that works until a day.",
        message: "Until {day}",
        values: { day: formatDate(endsAt) },
      })
    : t({ description: "A link that doesn't work anymore.", message: "Ended" });

  const opened = openedBy.map(({ at, name }) => `${name}, ${formatDate(at)}`).join(" · ");

  const openedWords = opened
    ? t({
        description:
          "Under a link to records of training: who opened it and when, by the names they gave.",
        message: "Opened by {people}",
        values: { people: opened },
      })
    : t({
        description: "Under a link to records of training that nobody opened.",
        message: "Nobody opened it yet",
      });

  return (
    <ListRow>
      <ListRowIcon>
        <LinkIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="wrap-anywhere">{what}</ListRowTitle>
        <ListRowDescription>{`${until} · ${openedWords}`}</ListRowDescription>
      </ListRowContent>
      {isOpen && (
        <Button
          aria-label={t({
            description:
              "Names the button “Stop it”, which ends a link to records of training. {what} is what the link shows, such as “Forklifts”.",
            message: "Stop it: {what}",
            values: { what },
          })}
          busy={pending}
          className="self-center"
          onClick={() => change(() => stopInspectorLinkAction({ company, input: { linkId: id } }))}
          variant="outline"
        >
          {t({ description: "Ends a link before its day.", message: "Stop it" })}
        </Button>
      )}
    </ListRow>
  );
}

/** The link is shown once: only whoever has it can open it, and nobody can look it up later. */
function MadeLink({ made, shows }: { made: { endsAt: Date; url: string }; shows: Link["shows"] }) {
  const t = useExtracted();
  const toWords = useShownWords();
  const formatDate = useFormatMomentDate();

  return (
    <>
      <p className="font-medium wrap-anywhere">{toWords(shows)}</p>
      <p className="bg-muted rounded-lg px-3 py-2.5 font-mono text-xs break-all select-all">
        {made.url}
      </p>
      <p className="text-muted-foreground">
        {t({
          description:
            "Under a new link to a company's records of training. {day} is the day it stops working.",
          message:
            "It shows these records and nothing else, until {day}. Whoever opens it says their name, and you see it here.",
          values: { day: formatDate(made.endsAt, "sentence") },
        })}
      </p>
    </>
  );
}

/** A link to what's picked, and the ones that are out, each to stop before its day. */
export function ShareProof({
  company,
  links,
  shown,
  shows,
}: {
  company: string;
  links: readonly Link[];
  shown: ShownProof;
  /** The same, by name. */
  shows: Link["shows"];
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const [made, setMade] = useState<{ endsAt: Date; url: string } | null>(null);

  const make = () =>
    change(() => makeInspectorLinkAction({ company, input: { days: DAYS, shown } }), {
      onReady: ({ endsAt, path }) => {
        setMade({ endsAt, url: new URL(path, globalThis.location.origin).toString() });
        setIsOpen(true);
      },
    });

  const copy = async (url: string) => {
    const { error } = await safeAsync(() => navigator.clipboard.writeText(url));

    if (error) {
      showErrorToast(t("Couldn’t copy it. Select the text and copy it."));
    } else {
      showSuccessToast(t("Copied"));
    }
  };

  const makeWords = t({
    description: "A button. Makes a link to records of training that ends after some days.",
    message: "Share for {days, plural, one {# day} other {# days}}",
    values: { days: DAYS },
  });

  return (
    <>
      <Button
        busy={pending && !isOpen}
        icon={<LinkIcon aria-hidden="true" />}
        onClick={() => (links.length > 0 ? setIsOpen(true) : make())}
        size="xl"
        variant="outline"
      >
        {links.length > 0
          ? t({
              description:
                "A button. Opens the links to a company's training records that are out, and makes a new one.",
              message: "Share",
            })
          : makeWords}
      </Button>
      <Drawer
        onOpenChange={setIsOpen}
        onOpenChangeComplete={(open) => !open && setMade(null)}
        open={isOpen}
      >
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>
              {made
                ? t({
                    description:
                      "Title over a new link that shows a company's records of training.",
                    message: "A link for the inspector",
                  })
                : t({
                    description: "Over the links made to a company's records.",
                    message: "Links",
                  })}
            </DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-4 pt-2 text-sm">
            {made ? (
              <MadeLink made={made} shows={shows} />
            ) : (
              <ListGroup>
                {links.map((link) => (
                  <LinkRow company={company} key={link.id} link={link} />
                ))}
              </ListGroup>
            )}
          </DrawerContent>
          <DrawerFooter>
            {made ? (
              <EnterButton onClick={() => void copy(made.url)} size="lg">
                {t({ description: "A button. Copies a link.", message: "Copy the link" })}
              </EnterButton>
            ) : (
              <EnterButton busy={pending} onClick={make} size="lg">
                {makeWords}
              </EnterButton>
            )}
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
