"use client";

import { SureButton } from "@/components/app/sure-button";
import { GiveRoleSheet } from "@/components/roles/give-role";
import { type RoleChoice } from "@/components/roles/job-fields";
import { useRoleProblems } from "@/components/roles/use-role-problems";
import { TeachingSheet } from "@/components/teaching/teaching-sheet";
import { endRoleAction, leaveStaffAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type SchoolJob } from "@zoonk/core/schools/roles/jobs";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useJobWords } from "./use-job-words";

type Person = { id: string; name: string };

/** Ends one job, such as coordinating, for somebody who goes on doing others. */
function EndJob({ job, person, schoolId }: { job: SchoolJob; person: Person; schoolId: string }) {
  const t = useExtracted();
  const nameJobs = useJobWords();
  const { change, pending } = useChange(useRoleProblems());

  return (
    <SureButton
      busy={pending}
      description={t("They lose the access it gives right away.")}
      edge="end"
      onSure={(close) =>
        change(() => endRoleAction({ roleId: job.id, schoolId }), { onDone: close })
      }
      size="sm"
      title={t("Take “{job}” from {name}?", { job: nameJobs([job]).join(", "), name: person.name })}
      variant="ghost"
    >
      {t({ description: "Ends someone's role at a school.", message: "Take away" })}
    </SureButton>
  );
}

/** What one of the staff does here: a teacher's subjects with their classes, then their other jobs. */
export function StaffJobs({
  canGive,
  canTeach,
  choices,
  jobs,
  person,
  roles,
  schoolId,
}: {
  /** Whoever gives jobs also takes them away. */
  canGive: boolean;
  /** Whoever keeps the classes says who teaches them. */
  canTeach: boolean;
  choices: readonly TeachingChoice[];
  jobs: readonly SchoolJob[];
  person: Person;
  roles: readonly RoleChoice[];
  schoolId: string;
}) {
  const t = useExtracted();
  const nameJobs = useJobWords();
  const [open, setOpen] = useState<"job" | "teaching" | null>(null);
  const taught = jobs.filter(({ role }) => role === "teacher");
  const others = jobs.filter(({ role }) => role !== "teacher");
  // Teaching more is the same list, so it isn't one more job.
  const more = roles.filter(({ role }) => role !== "teacher" || taught.length === 0);

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({ description: "Over someone's jobs at a school.", message: "What they do here" })}
        </PageSectionTitle>
        {canTeach && taught.length > 0 && choices.length > 0 && (
          <Button
            edge="end"
            onClick={() => setOpen("teaching")}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("Edit")}
          </Button>
        )}
      </PageSectionHeader>
      <ListGroup>
        {nameJobs(taught).map((words) => (
          <ListRow key={words}>
            <ListRowContent>
              <ListRowTitle className="whitespace-normal">{words}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        ))}
        {others.map((job) => (
          <ListRow className="items-center" key={job.id}>
            <ListRowContent>
              <ListRowTitle className="whitespace-normal">
                {nameJobs([job]).join(", ")}
              </ListRowTitle>
            </ListRowContent>
            {canGive && jobs.length > 1 && <EndJob job={job} person={person} schoolId={schoolId} />}
          </ListRow>
        ))}
      </ListGroup>
      {canGive && more.length > 0 && (
        <Button
          className="self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => setOpen("job")}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t({ description: "Gives one of the staff one more job.", message: "Add another job" })}
        </Button>
      )}
      {open === "teaching" && (
        <TeachingSheet
          choices={choices}
          jobs={taught}
          onClose={() => setOpen(null)}
          personId={person.id}
          schoolId={schoolId}
        />
      )}
      {open === "job" && (
        <GiveRoleSheet
          choices={choices}
          onClose={() => setOpen(null)}
          personId={person.id}
          roles={more}
          schoolId={schoolId}
        />
      )}
    </PageSection>
  );
}

/** Somebody who doesn't work here anymore. What they did stays in the record. */
export function LeaveStaff({ person, schoolId }: { person: Person; schoolId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(useRoleProblems());

  return (
    <SureButton
      busy={pending}
      className="self-start"
      description={t("They can’t get in anymore, from now on. What they did here stays.")}
      onSure={() =>
        change(() => leaveStaffAction({ personId: person.id, schoolId }), {
          onDone: () => router.replace("/people?show=staff"),
        })
      }
      title={t("Remove {name} from the school?", { name: person.name })}
      variant="outline"
    >
      {t("Remove from the school")}
    </SureButton>
  );
}
