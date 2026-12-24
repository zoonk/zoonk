"use client";

import { LabeledField } from "@/components/contracts/labeled-field";
import { TimeZoneField } from "@/components/contracts/time-zone-field";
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
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { getCountryChoices } from "@zoonk/utils/countries";
import { getLanguageName } from "@zoonk/utils/languages";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { openTeamAction } from "./_actions/open-team";

/** Who asked to talk, when it opens their company. */
type TeamRequest = { email: string | null; id: string; name: string; person: string | null };

function SelectField({
  children,
  label,
  name,
  ...props
}: { label: string; name: string } & Omit<
  React.ComponentProps<typeof NativeSelect>,
  "id" | "name"
>) {
  return (
    <LabeledField label={label}>
      {(id) => (
        <NativeSelect {...props} className="w-full" id={id} name={name} required>
          {children}
        </NativeSelect>
      )}
    </LabeledField>
  );
}

function TextField({
  defaultValue,
  label,
  name,
  type,
}: {
  defaultValue?: string;
  label: string;
  name: string;
  type?: "email";
}) {
  return (
    <LabeledField label={label}>
      {(id) => (
        <Input
          autoComplete="off"
          defaultValue={defaultValue}
          id={id}
          name={name}
          required
          type={type}
        />
      )}
    </LabeledField>
  );
}

function AddTeamForm({
  onAdded,
  request,
}: {
  onAdded: (companyId: string) => void;
  request?: TeamRequest;
}) {
  const [country, setCountry] = useState("");

  const [state, formAction, isAdding] = useAdminActionState<AdminActionState>({
    action: async (previous, formData) => {
      const { companyId, error } = await submitWithPasskey(openTeamAction, formData);

      if (companyId) {
        onAdded(companyId);
      }

      return { error, submissionId: previous.submissionId + 1 };
    },
    initialState: { error: null, submissionId: 0 },
    report: "inline",
  });

  return (
    <form
      className="contents"
      // React resets a form after its action, and a select would go back to its first option.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
    >
      <DrawerContent className="grid gap-x-4 gap-y-5 pt-3 sm:grid-cols-2">
        {request && <input name="requestId" type="hidden" value={request.id} />}
        <TextField defaultValue={request?.name} label="Name" name="name" />

        <SelectField
          label="Country"
          name="country"
          onChange={(event) => setCountry(event.target.value)}
          value={country}
        >
          <NativeSelectOption value="">Pick one</NativeSelectOption>
          {getCountryChoices({ userLanguage: "en" }).map(({ code, name }) => (
            <NativeSelectOption key={code} value={code}>
              {name}
            </NativeSelectOption>
          ))}
        </SelectField>

        {country && <TimeZoneField country={country} key={country} suggested={null} />}

        <SelectField defaultValue="en" label="Language its people read" name="language">
          {SUPPORTED_LOCALES.map((locale) => (
            <NativeSelectOption key={locale} value={locale}>
              {getLanguageName({ targetLanguage: locale, userLanguage: "en" })}
            </NativeSelectOption>
          ))}
        </SelectField>

        <TextField
          defaultValue={request?.person ?? undefined}
          label="Who will run it"
          name="ownerName"
        />
        <TextField
          defaultValue={request?.email ?? undefined}
          label="Their email"
          name="ownerEmail"
          type="email"
        />
      </DrawerContent>

      <DrawerFooter
        note={
          <p aria-live="polite" className="text-destructive-text min-h-5 text-sm">
            {state.error}
          </p>
        }
      >
        <DrawerClose
          render={
            <Button size="lg" variant="outline">
              Cancel
            </Button>
          }
        />
        <EnterButton busy={isAdding} type="submit">
          Add and invite
        </EnterButton>
      </DrawerFooter>
    </form>
  );
}

/** Opens one that never signed up. Whoever will run it gets an invitation, and the plan is the next step. */
export function AddTeamButton({ request }: { request?: TeamRequest }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerTrigger
        render={
          <Button icon={<PlusIcon aria-hidden="true" />} size="bar">
            Add a company
          </Button>
        }
      />
      <DrawerPopup className="sm:max-w-2xl">
        <DrawerHeader closeLabel="Close">
          <DrawerTitle>Add a company</DrawerTitle>
        </DrawerHeader>
        <AddTeamForm
          onAdded={(companyId) => {
            setOpen(false);
            router.push(`/teams/${companyId}?give=1`);
          }}
          request={request}
        />
      </DrawerPopup>
    </Drawer>
  );
}
