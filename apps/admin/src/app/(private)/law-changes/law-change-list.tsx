import { AdminSection, AdminSectionEmpty, AdminSectionSkeleton } from "@/components/admin-section";
import { getLawChanges } from "@/data/law-changes/list-law-changes";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { type LawChange } from "@zoonk/core/requirements/pages/law-pages";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { cn } from "@zoonk/ui/lib/utils";
import { SettleLawChange } from "./settle-law-change";

/** The lines that went and those that came, as a change to a file is read. */
function ChangedLines({ lines }: { lines: string[] }) {
  return (
    <ul className="bg-muted/50 flex max-h-96 flex-col gap-1.5 overflow-y-auto rounded-xl px-4 py-3 text-sm">
      {lines.map((line) => (
        <li
          className={cn(
            "wrap-anywhere",
            line.startsWith("-") ? "text-muted-foreground line-through" : "text-foreground",
          )}
          key={line}
        >
          <span className="sr-only">{line.startsWith("-") ? "Removed: " : "Added: "}</span>
          {line.slice(2)}
        </li>
      ))}
    </ul>
  );
}

function Change({ change, timeZone }: { change: LawChange; timeZone: string }) {
  const { cards, changedAt, hash, lines, name, readAt, url } = change;
  const site = new URL(url).hostname.replace(/^www\./u, "");

  return (
    <AdminSection
      action={<SettleLawChange hash={hash} url={url} />}
      description={
        <FactSegments
          facts={[
            site,
            changedAt && `changed ${formatDate(changedAt, { timeZone })}`,
            !changedAt && "we can’t read it, so open it yourself",
            !changedAt && readAt && `last opened ${formatDate(readAt, { timeZone })}`,
          ]}
        />
      }
      title={
        <a
          className="hit-area relative underline-offset-3 hover:underline"
          href={url}
          rel="noreferrer"
          target="_blank"
        >
          {name}
        </a>
      }
    >
      {lines && lines.length > 0 ? <ChangedLines lines={lines} /> : null}
      <ul className="flex flex-col gap-1 text-sm">
        {cards.map((card) => (
          <li key={card.id}>
            {card.name} <span className="text-muted-foreground font-mono text-xs">{card.id}</span>
          </li>
        ))}
      </ul>
    </AdminSection>
  );
}

export async function LawChangeList() {
  const [timeZone, changes] = await Promise.all([getAdminTimeZone(), getLawChanges()]);

  if (changes.length === 0) {
    return <AdminSectionEmpty>No official page has changed.</AdminSectionEmpty>;
  }

  return (
    <div className="flex max-w-3xl flex-col gap-10">
      {changes.map((change) => (
        <Change change={change} key={change.url} timeZone={timeZone} />
      ))}
    </div>
  );
}

export function LawChangeListSkeleton() {
  return <AdminSectionSkeleton description rows={3} />;
}
