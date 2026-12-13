"use client";

import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerTrigger } from "@zoonk/ui/components/drawer";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense, lazy, useRef, useState } from "react";
import { type EditMaterialProps } from "./edit-material-popup";

const EditMaterialPopup = lazy(() =>
  import("./edit-material-popup").then((mod) => ({ default: mod.EditMaterialPopup })),
);

export function EditMaterial({ attach, disabled, onSave, sources }: EditMaterialProps) {
  const t = useExtracted();
  const actions: React.ComponentProps<typeof Drawer>["actionsRef"] = useRef(null);
  const [opening, setOpening] = useState(false);
  const open = useRef(false);

  return (
    <Drawer
      actionsRef={actions}
      onOpenChange={(shown) => {
        open.current = shown;
        setOpening(shown);

        // Before the popup loads, there's no exit animation to finish closing the drawer.
        if (!shown && opening) {
          actions.current?.unmount();
        }
      }}
    >
      <DrawerTrigger
        render={
          <Button
            aria-label={t("Edit {field}", { field: t("Your material") })}
            busy={opening}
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
          ref={(popup) => {
            if (popup) {
              setOpening(false);
            }
          }}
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
