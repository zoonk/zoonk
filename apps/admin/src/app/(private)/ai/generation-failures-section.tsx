import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminToolbar } from "@/components/admin-page";
import { AdminSectionEmpty } from "@/components/admin-section";
import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminTabs } from "@/components/admin-tabs";
import { StateMark } from "@/components/state-mark";
import {
  GENERATION_WORKFLOWS,
  type GenerationFailure,
  LATEST_FAILURES_PER_WORKFLOW,
  getGenerationFailures,
} from "@/data/ai/get-generation-failures";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatCount, formatDateTime } from "@/lib/format";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { TableCell } from "@zoonk/ui/components/table";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { sumOf } from "@zoonk/utils/number";
import { pageIcon } from "../admin-navigation";
import {
  generationWorkflowLabels,
  generationWorkflowPages,
  getGenerationFailureHref,
} from "./_utils/ai-labels";
import { DismissAiFailureButton } from "./dismiss-ai-failure-button";
import { DismissAllAiFailuresDialog } from "./dismiss-all-ai-failures-dialog";

const columns: AdminTableColumn[] = [
  { label: "What was being written", twoLines: true },
  { label: "State", phone: "fact", size: "wide" },
  { align: "right", label: "Updated", phone: "hide", size: "text" },
  { align: "right", label: "", phone: "fact", size: "wide" },
];

function failureTitle(failure: GenerationFailure): string {
  if (failure.workflow === "lessonQuestion") {
    return `Answer to “${failure.label}”`;
  }

  return failure.label || "Untitled";
}

function FailureState({ failure, now }: { failure: GenerationFailure; now: number }) {
  if (failure.status === "failed") {
    return <StateMark state="failed" />;
  }

  const days = Math.floor((now - failure.updatedAt.getTime()) / MS_PER_DAY);

  return (
    <StateMark state="stuck">
      {days > 0 ? `Stuck for ${formatCount(days, "day")}` : "Stuck today"}
    </StateMark>
  );
}

/**
 * What failed to be written, or started and never finished, newest first, until staff dismiss it.
 * A kind's view keeps its count; a kind with nothing wrong has no view.
 */
export async function GenerationFailuresSection({ kind }: { kind: string | undefined }) {
  const timeZone = await getAdminTimeZone();
  const instant = await getRequestInstant();
  const now = instant.getTime();
  const { counts, latest } = await getGenerationFailures();
  const kinds = counts.filter((row) => row.failed + row.stuck > 0);
  const current = kinds.find((row) => row.workflow === kind);
  const emptied = !current && GENERATION_WORKFLOWS.find((workflow) => workflow === kind);
  const rows = current ? latest.filter((row) => row.workflow === current.workflow) : latest;
  const all = sumOf(kinds.map((row) => row.failed + row.stuck));
  const total = current ? current.failed + current.stuck : all;

  if (kinds.length === 0) {
    return <AdminSectionEmpty>Nothing failed and nothing is stuck.</AdminSectionEmpty>;
  }

  return (
    <>
      <AdminToolbar>
        <AdminTabs
          label="Kind"
          options={[
            { href: "/ai?tab=failed", isActive: !current && !emptied, label: "All" },
            ...kinds.map((row) => ({
              count: row.failed + row.stuck,
              href: `/ai?tab=failed&kind=${row.workflow}`,
              isActive: row.workflow === current?.workflow,
              label: generationWorkflowLabels[row.workflow],
            })),
          ]}
        />
        {emptied ? null : (
          <div className="ml-auto">
            <DismissAllAiFailuresDialog
              count={total}
              shownAt={new Date(now).toISOString()}
              workflow={current?.workflow}
            />
          </div>
        )}
      </AdminToolbar>

      {emptied ? (
        <AdminSectionEmpty>
          No {generationWorkflowLabels[emptied].toLowerCase()} failed or got stuck.
        </AdminSectionEmpty>
      ) : (
        <div className="flex flex-col gap-3">
          <AdminTableColumns columns={columns} emptyLabel="" isEmpty={false}>
            {rows.map((failure) => {
              const KindIcon = pageIcon(generationWorkflowPages[failure.workflow]);

              return (
                <AdminTableRow key={`${failure.workflow}|${failure.id}`}>
                  <AdminNameCell
                    href={getGenerationFailureHref(failure)}
                    icon={<KindIcon aria-label={generationWorkflowLabels[failure.workflow]} />}
                    note={generationWorkflowLabels[failure.workflow]}
                    title={failureTitle(failure)}
                  />
                  <TableCell>
                    <FailureState failure={failure} now={now} />
                  </TableCell>
                  <TableCell>{formatDateTime(failure.updatedAt, { timeZone })}</TableCell>
                  <TableCell>
                    <DismissAiFailureButton
                      run={failure.run}
                      targetId={failure.id}
                      workflow={failure.workflow}
                    />
                  </TableCell>
                </AdminTableRow>
              );
            })}
          </AdminTableColumns>
          {rows.length < total ? (
            <p className="text-muted-foreground text-compact">
              The newest {LATEST_FAILURES_PER_WORKFLOW} of each kind, of{" "}
              {total.toLocaleString("en")}.
            </p>
          ) : null}
        </div>
      )}
    </>
  );
}
