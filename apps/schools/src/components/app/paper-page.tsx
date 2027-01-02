"use client";

import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PrintArea } from "@zoonk/print/print-area";
import { Button } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { type ComponentProps } from "react";

/** One paper as the school prints it, with the button that does. */
export function PaperPage({
  children,
  print,
  ...page
}: Pick<ComponentProps<typeof PlaceChildPage>, "back" | "children" | "title"> & {
  /** What the button says. */
  print: string;
}) {
  return (
    <PlaceChildPage
      {...page}
      actions={
        <Button onClick={() => globalThis.print()} size="bar" variant="outline">
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          {print}
        </Button>
      }
    >
      <PrintArea onScreen="paper">{children}</PrintArea>
    </PlaceChildPage>
  );
}
