import { type ProductPlace as Place } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { CopyCode } from "@zoonk/learn/code/copy-code";
import { Kbd } from "@zoonk/ui/components/kbd";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, ChevronRightIcon, FileIcon, GlobeIcon, PointerIcon } from "lucide-react";
import { Fragment } from "react";
import { type Opened, readKeys, toOpened } from "../_utils/product-place";

const BOX_CLASS =
  "bg-background flex min-h-12 w-full items-center gap-3 rounded-lg border-2 px-4 py-2 text-base font-medium wrap-anywhere";

const KEY_CLASS = "text-foreground pointer-events-auto h-12 min-w-12 rounded-lg px-3.5 text-base";

type DrawingProps = {
  /** Copies what someone types there. */
  copy?: React.ReactNode;
  kind: Place["kind"];
  label: React.ReactNode;
  opens: Opened;
  /** What someone types there. */
  value: React.ReactNode;
};

function Control({ copy, kind, label, opens, value }: DrawingProps) {
  switch (kind) {
    case "press":
      return (
        <div className="relative max-w-full">
          <div className={cn(BOX_CLASS, "justify-center px-7 text-center")}>{label}</div>
          <PointerIcon
            aria-hidden="true"
            className="fill-background absolute -inset-e-3 -bottom-5 size-8 stroke-[1.5]"
          />
        </div>
      );
    case "keys":
      return <div className="flex flex-wrap justify-center gap-2">{label}</div>;
    case "open": {
      const Icon = opens === "file" ? FileIcon : GlobeIcon;

      return opens === "page" ? (
        <div className={BOX_CLASS}>
          <div className="min-w-0 grow">{label}</div>
          <ChevronRightIcon
            aria-hidden="true"
            className="text-muted-foreground size-5 shrink-0 rtl:-scale-x-100"
          />
        </div>
      ) : (
        <div className={cn(BOX_CLASS, opens === "address" && "rounded-full")} dir="ltr">
          <Icon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
          <div className="font-code min-w-0 grow text-sm">{label}</div>
        </div>
      );
    }
    case "choose":
      return (
        <div className={BOX_CLASS}>
          <div className="min-w-0 grow">{label}</div>
          <CheckIcon aria-hidden="true" className="text-progress size-5 shrink-0 stroke-3" />
        </div>
      );
    case "turnOn":
      return (
        <div className={BOX_CLASS}>
          <div className="min-w-0 grow">{label}</div>
          <div
            aria-hidden="true"
            className="bg-progress flex h-6 w-10 shrink-0 items-center justify-end rounded-full p-0.5"
          >
            <div className="bg-background size-5 rounded-full" />
          </div>
        </div>
      );
    case "type":
      return (
        <div className="flex w-full flex-col gap-1.5">
          <div className="text-muted-foreground text-sm">{label}</div>
          <div className={cn(BOX_CLASS, "relative font-normal", copy && "pe-12")}>
            <div className="min-w-0">
              {value}
              <span
                aria-hidden="true"
                className="bg-progress ms-0.5 inline-block h-[1.2em] w-0.5 rounded-full align-text-bottom"
              />
            </div>
            {copy && <div className="absolute inset-e-2 top-2">{copy}</div>}
          </div>
        </div>
      );
    case "see":
      return null;
    default:
      return kind satisfies never;
  }
}

const DOTS = ["close", "hide", "grow"];

/** Words come up on a screen, so they're drawn on one, with where it is along the top. */
function Window({
  label,
  opens,
  path,
}: Pick<DrawingProps, "label" | "opens"> & { path: React.ReactNode }) {
  return (
    <div className="bg-background flex w-full max-w-xl grow flex-col rounded-t-xl border-2 border-b-0">
      <div className="text-muted-foreground flex min-h-10 items-center gap-3 border-b px-3.5 py-2 text-sm">
        <div aria-hidden="true" className="flex shrink-0 gap-1.5">
          {DOTS.map((dot) => (
            <div className="bg-muted-foreground/30 size-2 rounded-full" key={dot} />
          ))}
        </div>
        {path}
      </div>
      <div
        className={cn(
          "flex grow items-center justify-center px-5 py-8 text-center text-balance wrap-anywhere",
          opens === "page" ? "text-xl font-semibold" : "font-code text-base",
        )}
      >
        {label}
      </div>
    </div>
  );
}

const PATH_CLASS =
  "text-muted-foreground flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm wrap-anywhere";

/** The ground a place is drawn on, for someone to read it, or to write it there. */
export function PlaceDrawing({
  className,
  path,
  ...control
}: DrawingProps & { className?: string; path: React.ReactNode }) {
  const isWindow = control.kind === "see";

  return (
    <div
      className={cn(
        "bg-muted/40 flex min-h-[max(13rem,34dvh)] w-full flex-col items-center rounded-xl border px-5 sm:min-h-[max(16rem,42dvh)]",
        isWindow ? "overflow-hidden pt-7" : "justify-center py-9",
        className,
      )}
      data-slot="product-place"
      translate="no"
    >
      {isWindow ? (
        <Window
          label={control.label}
          opens={control.opens}
          path={path && <div className={PATH_CLASS}>{path}</div>}
        />
      ) : (
        <div className="flex w-full max-w-88 flex-col items-center gap-4">
          {path && (
            <div className={cn(PATH_CLASS, "w-full justify-center text-center")}>{path}</div>
          )}
          <Control {...control} />
        </div>
      )}
    </div>
  );
}

export function PlaceKey({ children }: { children: React.ReactNode }) {
  return <Kbd className={KEY_CLASS}>{children}</Kbd>;
}

/**
 * The one thing people look for on a screen of the product nobody has a picture of: where it is, and
 * the button, the setting, the field or the words themselves. A drawing, so nothing on it is pressed.
 */
export function ProductPlace({
  canCopy = false,
  place: { kind, label, path, value = "" },
}: {
  canCopy?: boolean;
  place: Place;
}) {
  return (
    <PlaceDrawing
      copy={canCopy && kind === "type" && value && <CopyCode code={value} />}
      kind={kind}
      label={
        kind === "keys" ? readKeys(label).map((key) => <PlaceKey key={key}>{key}</PlaceKey>) : label
      }
      opens={toOpened(label)}
      path={
        path.length > 0 &&
        path.map((name, index) => (
          <Fragment key={name}>
            {index > 0 && (
              <ChevronRightIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
            )}
            <span>{name}</span>
          </Fragment>
        ))
      }
      value={value}
    />
  );
}
