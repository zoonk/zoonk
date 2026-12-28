"use client";

import { AdminBarMenu } from "@/components/admin-bar-buttons";
import { CopyLinkButton } from "@/components/copy-link-button";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import { type Course } from "@zoonk/db";
import { Button } from "@zoonk/ui/components/button";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { updateCourseAction } from "./_actions/update-course";

type EditedCourse = Pick<Course, "id" | "isTraining" | "slug" | "title">;

function SaveButton() {
  const status = useFormStatus();

  return (
    <EnterButton busy={status.pending} type="submit">
      Save changes
    </EnterButton>
  );
}

/**
 * The sheet's form. It mounts when the sheet opens, so closing the sheet drops the draft. While it
 * is open the draft is in state: React resets uncontrolled fields after a form action, and a save
 * the server refuses keeps what was typed.
 */
function CourseEditForm({ course, onSaved }: { course: EditedCourse; onSaved: () => void }) {
  const [title, setTitle] = useState(course.title);
  const [slug, setSlug] = useState(course.slug);
  const [isTraining, setIsTraining] = useState(course.isTraining);

  const [state, formAction] = useAdminActionState<AdminActionState>({
    action: async (previous, formData) => {
      const { error } = await submitWithPasskey(updateCourseAction, formData);

      return { error, submissionId: previous.submissionId + 1 };
    },
    initialState: { error: null, submissionId: 0 },
    onSuccess: onSaved,
    report: "inline",
  });

  return (
    <form action={formAction} className="contents">
      <DrawerContent className="flex flex-col gap-3 pt-2">
        <input name="id" type="hidden" value={course.id} />

        <FieldGroup>
          <Field>
            <FieldContent>
              <FieldLabel htmlFor="title">Title</FieldLabel>
              <Input
                id="title"
                name="title"
                onChange={(event) => setTitle(event.target.value)}
                required
                value={title}
              />
            </FieldContent>
          </Field>

          <Field>
            <FieldContent>
              <FieldLabel htmlFor="slug">Slug</FieldLabel>
              <Input
                autoCapitalize="none"
                autoCorrect="off"
                id="slug"
                name="slug"
                onChange={(event) => setSlug(event.target.value)}
                required
                spellCheck={false}
                value={slug}
              />
              <FieldDescription>Changing it breaks existing links to this course.</FieldDescription>
            </FieldContent>
          </Field>

          <Field orientation="horizontal">
            <Checkbox
              checked={isTraining}
              id="isTraining"
              name="isTraining"
              onCheckedChange={setIsTraining}
            />
            <FieldContent>
              <FieldLabel htmlFor="isTraining">Offer it to schools’ teachers</FieldLabel>
              <FieldDescription>
                It shows once all its lessons are written. A teacher who finishes it gets a
                certificate.
              </FieldDescription>
            </FieldContent>
          </Field>
        </FieldGroup>

        {/* Always a line tall, so the sheet doesn't grow when the save fails. */}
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
        <SaveButton />
      </DrawerFooter>
    </form>
  );
}

/** `link` is its public page's, null while nobody can open it. */
export function CourseActions({ course, link }: { course: EditedCourse; link: string | null }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {link && (
        <>
          <Button
            nativeButton={false}
            render={<a href={link} rel="noreferrer" target="_blank" />}
            size="bar"
            variant="outline"
          >
            Open page
          </Button>
          <CopyLinkButton link={link} name={course.title} size="bar" />
        </>
      )}

      <AdminBarMenu label="Course actions">
        <DropdownMenuItem onClick={() => setOpen(true)}>
          <PencilIcon aria-hidden="true" />
          Edit title and address
        </DropdownMenuItem>
      </AdminBarMenu>

      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <DrawerHeader closeLabel="Close">
            <DrawerTitle>Edit this course</DrawerTitle>
          </DrawerHeader>

          <CourseEditForm course={course} onSaved={() => setOpen(false)} />
        </DrawerPopup>
      </Drawer>
    </>
  );
}
