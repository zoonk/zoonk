import { TriangleAlertIcon } from "lucide-react";

/** What everyone with a child must know, right under their name and never behind a press. */
export function Alerts({ alerts }: { alerts: readonly string[] }) {
  return (
    alerts.length > 0 && (
      <ul className="flex flex-wrap gap-2" data-slot="alerts">
        {alerts.map((alert) => (
          <li
            className="bg-kind-review/15 flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-base font-semibold wrap-anywhere"
            key={alert}
          >
            <TriangleAlertIcon aria-hidden="true" className="text-warning-text size-5 shrink-0" />
            {alert}
          </li>
        ))}
      </ul>
    )
  );
}
