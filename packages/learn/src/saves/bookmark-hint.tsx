import { DownloadIcon, EllipsisIcon, XIcon } from "lucide-react";
import { SavedBookmarkIcon } from "./save-button";

function MapBranches() {
  return (
    <svg
      aria-hidden="true"
      className="text-kind-mind-map h-28 w-full"
      viewBox="0 0 240 100"
      fill="currentColor"
    >
      <path
        stroke="currentColor"
        strokeWidth="3"
        fill="none"
        d="M120 50C70 50 90 20 40 20M120 50C70 50 90 80 40 80M120 50C170 50 150 20 200 20M120 50C170 50 150 80 200 80"
      />
      <rect x="88" y="40" width="64" height="20" rx="10" />
      <rect x="12" y="14" width="44" height="12" rx="6" />
      <rect x="12" y="74" width="44" height="12" rx="6" />
      <rect x="184" y="14" width="44" height="12" rx="6" />
      <rect x="184" y="74" width="44" height="12" rx="6" />
    </svg>
  );
}

export function BookmarkHint(props: { kind: "lesson"; title: string | null } | { kind: "map" }) {
  return (
    <div
      aria-hidden="true"
      className="border-border @container/hint flex w-full max-w-md flex-col overflow-hidden rounded-2xl border"
      data-slot="bookmark-hint"
    >
      <div className="flex h-14 items-center gap-3 border-b px-4 @max-[10rem]/hint:gap-1 @max-[10rem]/hint:px-2">
        <XIcon className="text-muted-foreground size-5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-center text-sm font-medium">
          {props.kind === "lesson" && props.title}
        </span>
        <span className="bg-energy/15 ring-energy/40 flex size-9 shrink-0 items-center justify-center rounded-full ring-2">
          <SavedBookmarkIcon className="text-energy size-4.5" saved={false} />
        </span>
        {props.kind === "map" ? (
          <DownloadIcon className="text-muted-foreground size-5 shrink-0" />
        ) : (
          <EllipsisIcon className="text-muted-foreground size-5 shrink-0" />
        )}
      </div>
      {props.kind === "map" ? (
        <MapBranches />
      ) : (
        <div className="flex flex-col gap-3 px-5 py-5">
          <span className="bg-surface-3 h-2 w-2/3 rounded-full" />
          <span className="bg-surface-3 h-2 w-11/12 rounded-full" />
          <span className="bg-surface-3 h-2 w-4/5 rounded-full" />
          <span className="bg-surface-3 h-2 w-1/2 rounded-full" />
        </div>
      )}
    </div>
  );
}
