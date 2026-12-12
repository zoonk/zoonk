"use client";

import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerTrigger } from "@zoonk/ui/components/drawer";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense, lazy, useRef } from "react";
import { type EditMaterialProps } from "./edit-material-popup";

const EditMaterialPopup = lazy(() =>
  import("./edit-material-popup").then((mod) => ({ default: mod.EditMaterialPopup })),
);

export function EditMaterial({ attach, disabled, onSave, sources }: EditMaterialProps) {
  const t = useExtracted();
  const open = useRef(false);

  return (
    <Drawer
      onOpenChange={(shown) => {
        open.current = shown;
      }}
    >
      <DrawerTrigger
        render={
          <Button
            aria-label={t("Edit {field}", { field: t("Your material") })}
            className="text-muted-foreground -my-2 shrink-0"
            disabled={disabled}
            edge="end"
            size="icon"
            variant="ghost"
          />
        }
      >
        <PencilIcon aria-hidden="true" />
      </DrawerTrigger>
      <Suspense>
        <EditMaterialPopup
          attach={attach}
          disabled={disabled}
          sources={sources}
          onSave={(items) => {
            if (open.current) {
              onSave(items);
            }
          }}
        />
      </Suspense>
    </Drawer>
  );
}
