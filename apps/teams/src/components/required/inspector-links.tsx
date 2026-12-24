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
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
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

/** The link is shown once: only whoever has it can open it, and nobody can look it up later. */
export function ShareProof({ company, shown }: { company: string; shown: ShownProof }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { change, pending } = useChange();
  const [made, setMade] = useState<{ endsAt: Date; url: string } | null>(null);

  const make = () =>
    change(() => makeInspectorLinkAction({ company, input: { days: DAYS, shown } }), {
      onReady: ({ endsAt, path }) =>
        setMade({ endsAt, url: new URL(path, globalThis.location.origin).toString() }),
    });

  const copy = async (url: string) => {
    const { error } = await safeAsync(() => navigator.clipboard.writeText(url));

    if (error) {
      showErrorToast(t("Couldn’t copy it. Select the text and copy it."));
    } else {
      showSuccessToast(t("Copied"));
    }
  };

  return (
    <>
      <Button
        busy={pending}
        icon={<LinkIcon aria-hidden="true" />}
        onClick={make}
        size="xl"
        variant="outline"
      >
        {t({
          description: "A button. Makes a link to records of training that ends after some days.",
          message: "Share for {days, plural, one {# day} other {# days}}",
          values: { days: DAYS },
        })}
      </Button>
      <Drawer onOpenChange={(open) => !open && setMade(null)} open={made !== null}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>
              {t({
                description: "Title over a new link that shows a company's records of training.",
                message: "A link for the inspector",
              })}
            </DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-4 pt-2 text-sm">
            <p className="bg-muted rounded-lg px-3 py-2.5 font-mono text-xs break-all select-all">
              {made?.url}
            </p>
            <p className="text-muted-foreground">
              {made &&
                t({
                  description:
                    "Under a new link to a company's records of training. {day} is the day it stops working.",
                  message:
                    "It shows these records and nothing else, until {day}. Whoever opens it says their name, and you see it here.",
                  values: { day: formatDate(made.endsAt) },
                })}
            </p>
          </DrawerContent>
          <DrawerFooter>
            <EnterButton onClick={() => made && void copy(made.url)} size="lg">
              {t({ description: "A button. Copies a link.", message: "Copy the link" })}
            </EnterButton>
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>
    </>
  );
}

function LinkRow({ company, link }: { company: string; link: Link }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { change, pending } = useChange();
  const { endsAt, id, isOpen, openedBy } = link;

  const opened = openedBy.map(({ at, name }) => `${name}, ${formatDate(at)}`).join(" · ");

  return (
    <ListRow>
      <ListRowIcon>
        <LinkIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {isOpen
            ? t({
                description: "A link that works until a day.",
                message: "Until {day}",
                values: { day: formatDate(endsAt) },
              })
            : t({ description: "A link that doesn't work anymore.", message: "Ended" })}
        </ListRowTitle>
        <ListRowDescription>
          {opened
            ? t({
                description:
                  "Under a link to records of training: who opened it and when, by the names they gave.",
                message: "Opened by {people}",
                values: { people: opened },
              })
            : t({
                description: "Under a link to records of training that nobody opened.",
                message: "Nobody opened it yet",
              })}
        </ListRowDescription>
      </ListRowContent>
      {isOpen && (
        <Button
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

export function InspectorLinks({ company, links }: { company: string; links: readonly Link[] }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "Over the links made to a company's records.", message: "Links" })}
      </PageSectionTitle>
      <ListGroup>
        {links.map((link) => (
          <LinkRow company={company} key={link.id} link={link} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
