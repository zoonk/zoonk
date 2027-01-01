"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { AdminSection } from "@/components/admin-section";
import { type ContractFacts } from "@zoonk/core/contracts/contract-terms";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { Textarea } from "@zoonk/ui/components/textarea";
import { MailIcon, PhoneIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { changeFactsAction } from "./_actions/change-facts";
import { type AttachedFile, ContractFileField } from "./contract-file-field";
import { LabeledField } from "./labeled-field";

function EditFacts({ contractId, facts }: { contractId: string; facts: ContractFacts }) {
  const [open, setOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isSendingFile, startSendingFile] = useTransition();
  // React resets uncontrolled fields after a form action, and a failed save keeps what was typed.
  const [typed, setTyped] = useState(facts);

  const write = (name: keyof ContractFacts, value: string) =>
    setTyped((before) => ({ ...before, [name]: value }));

  const [file, setFile] = useState<AttachedFile | null>(
    facts.fileUrl ? { fileName: facts.fileName ?? "", fileUrl: facts.fileUrl } : null,
  );

  const field = (name: keyof ContractFacts, label: string, type = "text") => (
    <LabeledField label={label}>
      {(id) => (
        <Input
          id={id}
          name={name}
          onChange={(event) => write(name, event.target.value)}
          type={type}
          value={typed[name] ?? ""}
        />
      )}
    </LabeledField>
  );

  return (
    <>
      <Button
        aria-label="Edit who to talk to and the notes"
        edge="end"
        onClick={() => setOpen(true)}
        size="sm"
        variant="ghost"
      >
        Edit
      </Button>
      <AdminConfirmDialog
        action={changeFactsAction}
        confirmDisabled={isSendingFile}
        confirmLabel="Save"
        description={fileError ?? "None of this changes the plan."}
        onOpenChange={setOpen}
        open={open}
        sheet
        title="Contact and notes"
      >
        <input name="contractId" type="hidden" value={contractId} />
        <input name="fileName" type="hidden" value={file?.fileName ?? ""} />
        <input name="fileUrl" type="hidden" value={file?.fileUrl ?? ""} />
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          {field("contactName", "Name")}
          {field("contactRole", "What they do there")}
          {field("contactPhone", "Phone", "tel")}
          {field("contactEmail", "Email", "email")}
          <LabeledField className="sm:col-span-2" label="Notes">
            {(id) => (
              <Textarea
                id={id}
                name="notes"
                onChange={(event) => write("notes", event.target.value)}
                value={typed.notes ?? ""}
              />
            )}
          </LabeledField>
          {field("orderNumber", "Order number")}
          <LabeledField label="Signed contract">
            {(id) => (
              <ContractFileField
                file={file}
                id={id}
                onChange={setFile}
                onError={setFileError}
                sending={isSendingFile}
                startSending={startSendingFile}
              />
            )}
          </LabeledField>
        </div>
      </AdminConfirmDialog>
    </>
  );
}

/** Who to call about it, and what we should remember. Only our team sees either. */
export function ContractContact({
  contractId,
  facts,
}: {
  contractId: string;
  facts: ContractFacts;
}) {
  const { contactEmail, contactName, contactPhone, contactRole, notes } = facts;

  return (
    <>
      <AdminSection
        action={<EditFacts contractId={contractId} facts={facts} key={JSON.stringify(facts)} />}
        title="Who to talk to"
      >
        {contactName ? (
          <div className="flex items-center gap-3">
            <PersonAvatar person={{ image: null, name: contactName }} size="default" />
            <span className="flex min-w-0 flex-1 flex-col text-sm">
              <span className="truncate font-medium">{contactName}</span>
              {contactRole && (
                <span className="text-muted-foreground truncate text-xs">{contactRole}</span>
              )}
            </span>
            {contactEmail && (
              <a
                aria-label={`Email ${contactName}`}
                className={buttonVariants({ size: "icon-bar", variant: "outline" })}
                href={`mailto:${contactEmail}`}
                title={contactEmail}
              >
                <MailIcon aria-hidden="true" />
              </a>
            )}
            {contactPhone && (
              <a
                aria-label={`Call ${contactName}`}
                className={buttonVariants({ size: "icon-bar", variant: "outline" })}
                href={`tel:${contactPhone.replaceAll(/[^\d+]/gu, "")}`}
                title={contactPhone}
              >
                <PhoneIcon aria-hidden="true" />
              </a>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Nobody yet.</p>
        )}
      </AdminSection>

      {notes && (
        <AdminSection title="Notes">
          <p className="text-sm leading-6 whitespace-pre-line">{notes}</p>
        </AdminSection>
      )}
    </>
  );
}
