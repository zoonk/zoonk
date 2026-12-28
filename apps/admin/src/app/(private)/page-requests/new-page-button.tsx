"use client";

import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { PlusIcon, RotateCwIcon } from "lucide-react";
import { useState } from "react";
import { NewPageForm, type PageDraft, type PageKind } from "./new-page-form";

const TITLES = { course: "New course page", exam: "New exam page" } as const;

/** In a list's bar it starts a page from nothing. */
export function NewPageButton({ kind }: { kind: PageKind }) {
  return (
    <PageDrawer
      kind={kind}
      trigger={
        <Button icon={<PlusIcon aria-hidden="true" />} size="bar" variant="outline">
          {TITLES[kind]}
        </Button>
      }
    />
  );
}

/** Beside an exam or a request that has no page: the same form, already filled in. */
export function MakePageButton({
  again = false,
  draft,
  kind,
  size = "sm",
}: {
  again?: boolean;
  draft: PageDraft;
  kind: PageKind;
  size?: "bar" | "sm";
}) {
  return (
    <PageDrawer
      draft={draft}
      kind={kind}
      trigger={
        <Button
          aria-label={again ? `Try ${draft.name} again` : `Make ${draft.name}'s page`}
          className={size === "sm" ? ROW_BUTTON_CLASS : undefined}
          icon={again ? <RotateCwIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
          size={size}
          variant="outline"
        >
          {again ? "Try again" : "Make page"}
        </Button>
      }
    />
  );
}

function PageDrawer({
  draft,
  kind,
  trigger,
}: {
  draft?: PageDraft;
  kind: PageKind;
  trigger: React.ReactElement;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerTrigger render={trigger} />

      <DrawerPopup>
        <DrawerHeader closeLabel="Close">
          <DrawerTitle>{TITLES[kind]}</DrawerTitle>
        </DrawerHeader>

        <NewPageForm draft={draft} kind={kind} onDone={() => setOpen(false)} />
      </DrawerPopup>
    </Drawer>
  );
}
