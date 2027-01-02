"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { type Route } from "next";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { ContractForm } from "./contract-form";

const OpenPlanSheet = createContext<(() => void) | undefined>(undefined);

/** The header draws its buttons once for each width, so they share the one form below. */
export function PlanButton({ hasPlan, isMain }: { hasPlan: boolean; isMain: boolean }) {
  const open = useContext(OpenPlanSheet);

  return (
    <Button onClick={open} size="bar" variant={isMain ? "default" : "outline"}>
      {hasPlan ? "Change the plan" : "Give a plan"}
    </Button>
  );
}

/** `startsOpen` comes from a link to the form, and closing it leaves the page's own address, `path`. */
export function ContractPlanSheet({
  children,
  description,
  hasPlan,
  name,
  path,
  startsOpen,
  thenOpen = null,
  ...form
}: Omit<React.ComponentProps<typeof ContractForm>, "onGiven"> & {
  children: React.ReactNode;
  description: string;
  hasPlan: boolean;
  name: string;
  path: Route;
  startsOpen: boolean;
  /** Where to go once the plan is given. */
  thenOpen?: Route | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(startsOpen);

  function change(isOpen: boolean) {
    setOpen(isOpen);

    if (!isOpen && startsOpen) {
      router.replace(path, { scroll: false });
    }
  }

  function onGiven() {
    if (thenOpen) {
      setOpen(false);
      router.replace(thenOpen, { scroll: false });
    } else {
      change(false);
    }
  }

  return (
    <OpenPlanSheet value={() => setOpen(true)}>
      {children}

      <Drawer onOpenChange={change} open={open}>
        <DrawerPopup className="sm:max-w-2xl">
          <DrawerHeader closeLabel="Close">
            <DrawerTitle>{hasPlan ? `Change ${name}’s plan` : `Give ${name} a plan`}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </DrawerHeader>

          <ContractForm
            {...form}
            // What they have changed, so the next form starts from it.
            key={JSON.stringify([form.draft, form.running])}
            onGiven={onGiven}
          />
        </DrawerPopup>
      </Drawer>
    </OpenPlanSheet>
  );
}
