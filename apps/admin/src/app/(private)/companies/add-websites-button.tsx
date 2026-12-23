"use client";

import { formatCount } from "@/lib/format";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { Field, FieldContent, FieldLabel } from "@zoonk/ui/components/field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { addWebsitesAction } from "./_actions/add-websites";
import { readWebsites } from "./read-websites";

const MAX_WEBSITES = 50;

function MakeButton({ count }: { count: number }) {
  const status = useFormStatus();

  return (
    <EnterButton busy={status.pending} disabled={count === 0 || count > MAX_WEBSITES} type="submit">
      {count > 1 ? `Make ${count} pages` : "Make the page"}
    </EnterButton>
  );
}

function WebsiteCount({ count }: { count: number }) {
  return (
    <span
      className={cn(
        "text-muted-foreground font-mono text-xs",
        count > MAX_WEBSITES && "text-destructive-text",
      )}
    >
      <span aria-hidden="true">
        {count}/{MAX_WEBSITES}
      </span>
      <span className="sr-only">
        {formatCount(count, "website")} of {MAX_WEBSITES}
      </span>
    </span>
  );
}

/** The addresses a page couldn't be made for stay in the box, so only they need another look. */
function AddWebsitesForm({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const count = readWebsites(text).length;

  const [state, formAction] = useAdminActionState<AdminActionState>({
    action: async (previous, formData) => {
      const { error, refused } = await submitWithPasskey(addWebsitesAction, formData);
      const submissionId = previous.submissionId + 1;

      if (error || refused.length === 0) {
        return { error, submissionId };
      }

      setText(refused.join("\n"));

      return {
        error: `No page can be made for ${refused.length === 1 ? "this one" : "these"}. The rest are on their way.`,
        submissionId,
      };
    },
    initialState: { error: null, submissionId: 0 },
    onSuccess: onDone,
    report: "inline",
  });

  return (
    <form action={formAction} className="contents">
      <DrawerContent className="flex flex-col gap-3 pt-2">
        <Field>
          <FieldContent>
            <div className="flex items-baseline justify-between gap-4">
              <FieldLabel htmlFor="websites">One website per line</FieldLabel>
              <WebsiteCount count={count} />
            </div>
            <Textarea
              autoCapitalize="none"
              autoCorrect="off"
              className="h-56 resize-none"
              id="websites"
              name="websites"
              onChange={(event) => setText(event.target.value)}
              placeholder={"company.com\nanother.com"}
              required
              spellCheck={false}
              value={text}
            />
          </FieldContent>
        </Field>

        {/* Always a line tall, so the sheet doesn't grow when an address is refused. */}
        <p
          aria-live="polite"
          className="text-destructive-text min-h-4 text-xs"
          key={state.submissionId}
        >
          {state.error}
        </p>
      </DrawerContent>

      <DrawerFooter>
        <DrawerClose
          render={
            <Button size="lg" variant="outline">
              Cancel
            </Button>
          }
        />
        <MakeButton count={count} />
      </DrawerFooter>
    </form>
  );
}

export function AddWebsitesButton() {
  const [open, setOpen] = useState(false);

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerTrigger
        render={
          <Button icon={<PlusIcon aria-hidden="true" />} size="bar" variant="outline">
            Add websites
          </Button>
        }
      />

      <DrawerPopup>
        <DrawerHeader closeLabel="Close">
          <DrawerTitle>Make pages to send</DrawerTitle>
        </DrawerHeader>

        <AddWebsitesForm onDone={() => setOpen(false)} />
      </DrawerPopup>
    </Drawer>
  );
}
