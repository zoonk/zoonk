import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { CompanyLogo } from "@/components/company-logo";
import { listUndoablePageDisputes } from "@/data/companies/list-companies";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { type UndoableDispute } from "@zoonk/core/brands/pages/handovers";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { Button } from "@zoonk/ui/components/button";
import { undoHandoverAction } from "./_actions/undo-handover";

function Settled({ dispute, timeZone }: { dispute: UndoableDispute; timeZone: string }) {
  const { company, givenAt, id, owners, runsItNow } = dispute;
  const website = company.domain ?? company.slug;

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <CompanyLogo logo={company.logo} name={company.name} />

        <div className="min-w-0">
          <span className="font-medium wrap-anywhere">{website}</span>
          <span className="text-muted-foreground block text-xs wrap-anywhere">
            <FactSegments
              facts={[runsItNow && `To ${runsItNow}`, formatDate(givenAt, { timeZone })]}
            />
          </span>
        </div>
      </div>

      <AdminConfirmDialog
        action={undoHandoverAction}
        confirmLabel="Give it back"
        description={`${owners.join(", ")} and their team get it back, with what they kept there. ${runsItNow ?? "Whoever has it"} loses it, and we tell everyone. Public courses made since then stay on the page. Plans don't come back.`}
        destructive
        title={`Give ${website}'s page back?`}
        trigger={
          <Button className={ROW_BUTTON_CLASS} size="sm" variant="outline">
            Undo
          </Button>
        }
      >
        <input name="disputeId" type="hidden" value={id} />
      </AdminConfirmDialog>
    </li>
  );
}

/** Pages given away in the last 30 days, while that can still be undone. */
export async function SettledList() {
  const [timeZone, disputes] = await Promise.all([getAdminTimeZone(), listUndoablePageDisputes()]);

  if (disputes.length === 0) {
    return null;
  }

  return (
    <section className="mt-12 flex max-w-2xl flex-col gap-1">
      <h2 className="text-sm font-semibold">Given in the last 30 days</h2>

      <ul className="divide-y text-sm">
        {disputes.map((dispute) => (
          <Settled dispute={dispute} key={dispute.id} timeZone={timeZone} />
        ))}
      </ul>
    </section>
  );
}
