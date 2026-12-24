import { AdminSection } from "@/components/admin-section";
import { Link } from "@/components/link";
import { StateMark } from "@/components/state-mark";
import { type getContentFix } from "@/data/content-fixes/get-content-fix";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime } from "@/lib/format";
import { LINK_CLASS } from "@/lib/link-class";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import {
  contentFixState,
  contentFixStatusLabels,
  contentFixStatusTones,
} from "../content-fix-status";
import { type ContentFixViewer } from "../content-fix-viewer";
import { RevertForm } from "./content-fix-revert";

type ContentFixDetail = NonNullable<Awaited<ReturnType<typeof getContentFix>>>;

const OUTCOMES = {
  applied: "Applied. Learners get the changed content.",
  approved: "Approved with a passkey. It hasn't applied yet.",
  rejected: "Rejected. Nothing changed.",
  reverted: "Applied, then undone. Learners get the content from before this fix.",
  stale: "Out of date. Nothing changed.",
  withdrawn: "Withdrawn by whoever proposed it. Nothing changed.",
} as const;

/** What was decided, by whom, and the fixes that undo it. */
export async function ContentFixOutcome({
  fix,
  viewer,
}: {
  fix: ContentFixDetail;
  viewer: ContentFixViewer;
}) {
  const state = contentFixState(fix);

  if (state === "proposed") {
    return null;
  }

  const timeZone = await getAdminTimeZone();

  const canUndo = state === "applied" && !fix.changes.some((change) => change.op === "mergeInto");

  const undoing = fix.revertedBy.filter(
    (revert) => revert.status !== "rejected" && revert.status !== "withdrawn",
  );

  return (
    <AdminSection title="Decision">
      <div className="flex flex-col gap-1 text-sm">
        <StateMark className="font-medium" state={state} tone={contentFixStatusTones[state]}>
          {OUTCOMES[state]}
        </StateMark>
        <p className="text-muted-foreground">
          <FactSegments
            facts={[
              fix.status === "stale" ? fix.staleReason : null,
              fix.decider?.name,
              fix.decidedAt ? formatDateTime(fix.decidedAt, { timeZone }) : null,
            ]}
          />
        </p>
      </div>

      {undoing.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {undoing.map((revert) => (
            <li key={revert.id}>
              <Link className={LINK_CLASS} href={`/content-fixes/${revert.id}`}>
                The fix that undoes it
              </Link>{" "}
              <span className="text-muted-foreground">
                · {contentFixStatusLabels[revert.status]}
              </span>
            </li>
          ))}
        </ul>
      )}

      {canUndo && <RevertForm fixId={fix.id} />}
      {fix.status === "approved" && (
        <p className="text-muted-foreground max-w-2xl text-sm">
          {fix.deciderId === viewer.id
            ? "Applying stopped before it finished. Finishing needs no passkey."
            : `Applying stopped before it finished. Only ${fix.decider?.name ?? "whoever approved it"} can finish it.`}
        </p>
      )}
    </AdminSection>
  );
}
