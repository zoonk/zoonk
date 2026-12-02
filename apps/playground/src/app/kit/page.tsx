import { KIT_PIECES } from "@/design-system/kit";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PreviewFrame } from "../_components/preview-frame";
import { SiteNav } from "../_components/site-nav";
import { TabNav } from "../_components/tab-nav";
import { PREVIEW_DEVICES } from "../_utils/gallery-params";
import { type KitSelection, kitHref, kitShowHref, parseKit } from "./_utils";

export const metadata: Metadata = { title: "Screen kit" };

const DEVICE_LABELS = { desktop: "Desktop", phone: "Phone" } as const;

function KitNav({ current, device }: Pick<KitSelection, "device"> & { current: string }) {
  return (
    <nav aria-label="Pieces" className="-mx-2.5 flex flex-col px-2.5 max-lg:order-last">
      <ul className="flex flex-col">
        {KIT_PIECES.map((piece) => (
          <li key={piece.id}>
            <Link
              aria-current={piece.id === current ? "page" : undefined}
              className={cn(
                "hover:bg-muted hit-area relative -mx-2.5 block rounded-lg px-2.5 py-1.25 text-sm max-lg:py-3",
                piece.id === current && "bg-muted",
              )}
              href={kitHref({ device, piece: piece.id })}
              prefetch
            >
              <span className="block truncate">{piece.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

async function Kit({ searchParams }: Pick<PageProps<"/kit">, "searchParams">) {
  const selection = parseKit(await searchParams);

  if (!selection) {
    return null;
  }

  const { device, piece, state } = selection;
  const src = kitShowHref({ piece: piece.id, state });

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <KitNav current={piece.id} device={device} />

      <section aria-label={`${piece.title} preview`} className="flex min-w-0 flex-col gap-4">
        <div className="flex max-w-lg flex-col gap-1">
          <h2 className="font-semibold">{piece.title}</h2>
          <p className="text-muted-foreground text-sm leading-5.5">{piece.summary}</p>
          <p className="text-muted-foreground font-mono text-xs">{piece.file}</p>
        </div>

        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <TabNav
            label="State"
            options={piece.states.map((option) => ({
              href: kitHref({ device, piece: piece.id, state: option.id }),
              isActive: option.id === state,
              label: option.label,
            }))}
          />

          <TabNav
            label="Device"
            options={PREVIEW_DEVICES.map((option) => ({
              href: kitHref({ device: option, piece: piece.id, state }),
              isActive: option === device,
              label: DEVICE_LABELS[option],
            }))}
          />

          <a
            className="text-muted-foreground text-compact hit-area relative underline-offset-4 hover:underline"
            href={src}
            rel="noreferrer"
            target="_blank"
          >
            Open alone
          </a>
        </div>

        <PreviewFrame device={device} src={src} title={piece.title} />
      </section>
    </div>
  );
}

function KitSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <Skeleton className="h-96 w-full rounded-xl" />
      <Skeleton className="h-208 w-98 rounded-xl" />
    </div>
  );
}

export default function KitPage({ searchParams }: PageProps<"/kit">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-section">Screen kit</h1>
          <p className="text-muted-foreground text-sm">
            The shared pieces screens are composed from, in every state. Nothing is saved.
          </p>
        </div>

        <SiteNav current="kit" />
      </header>

      <Suspense fallback={<KitSkeleton />}>
        <Kit searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
