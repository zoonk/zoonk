"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { cn } from "@zoonk/ui/lib/utils";
import { BanIcon, EllipsisIcon, PencilIcon, RefreshCwIcon } from "lucide-react";
import { useId, useState } from "react";
import { changeAddressAction } from "./_actions/change-address";
import { remakePageAction } from "./_actions/remake-page";
import { takeDownPageAction } from "./_actions/take-down-page";

type Dialog = "address" | "remake" | "takeDown";

export function CompanyMenu({
  organizationId,
  slug,
  website,
}: {
  organizationId: string;
  slug: string;
  website: string;
}) {
  const id = useId();
  const [open, setOpen] = useState<Dialog | null>(null);

  const dialogOf = (kind: Dialog) => ({
    onOpenChange: (isOpen: boolean) => setOpen(isOpen ? kind : null),
    open: open === kind,
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={`More for ${website}`}
              className={cn(ROW_BUTTON_CLASS, "max-md:px-3")}
              size="sm"
              variant="ghost"
            >
              <EllipsisIcon aria-hidden="true" />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setOpen("address")}>
            <PencilIcon aria-hidden="true" />
            Change address
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setOpen("remake")}>
            <RefreshCwIcon aria-hidden="true" />
            Make again
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setOpen("takeDown")} variant="destructive">
            <BanIcon aria-hidden="true" />
            Take down
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AdminConfirmDialog
        {...dialogOf("address")}
        action={changeAddressAction}
        confirmLabel="Change"
        description={`Links to ${slug}.zoonk.app keep working, and nobody else can have it. Give a name only to the company people know by it.`}
        title={`Change ${website}'s address?`}
      >
        <input name="organizationId" type="hidden" value={organizationId} />
        <div className="flex flex-col gap-2">
          <Label htmlFor={id}>Name before .zoonk.app</Label>
          <Input
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            defaultValue={slug}
            id={id}
            name="slug"
            required
            spellCheck={false}
          />
        </div>
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogOf("remake")}
        action={remakePageAction}
        confirmLabel="Make again"
        description="Reads the website again, finds its products and writes its courses, in a few minutes. Courses people started, and everything the company added or changed, stay."
        title={`Make ${website}'s page again?`}
      >
        <input name="organizationId" type="hidden" value={organizationId} />
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogOf("takeDown")}
        action={takeDownPageAction}
        confirmLabel="Take down"
        description="Nobody can open it anymore, its team included, and typing the website never makes it again."
        destructive
        title={`Take down ${website}'s page?`}
      >
        <input name="organizationId" type="hidden" value={organizationId} />
      </AdminConfirmDialog>
    </>
  );
}
