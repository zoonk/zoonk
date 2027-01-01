import { type ProductPlace as Place } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { CopyCode } from "@zoonk/learn/code/copy-code";
import { Kbd } from "@zoonk/ui/components/kbd";
import { cn } from "@zoonk/ui/lib/utils";
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronRightIcon,
  FileIcon,
  GlobeIcon,
  PointerIcon,
} from "lucide-react";
import { Fragment } from "react";
import { type Opened, readKeys, toOpened } from "../_utils/product-place";

const BOX_CLASS =
  "bg-background flex min-h-12 w-full min-w-0 items-center gap-3 rounded-lg border-2 px-4 py-2 text-base font-medium wrap-anywhere";

const KEY_CLASS = "text-foreground pointer-events-auto h-12 min-w-12 rounded-lg px-3.5 text-base";

type DrawingProps = {
  /** Copies what someone types there, or opens. */
  copy?: React.ReactNode;
  /** An address people can open from here. */
  href?: string;
  kind: Place["kind"];
  label: React.ReactNode;
  opens: Opened;
  /** What someone types there. */
  value: React.ReactNode;
};

function Opens({ copy, href, label, opens }: Omit<DrawingProps, "kind" | "value">) {
  if (opens === "page") {
    return (
      <div className={BOX_CLASS}>
        <div className="min-w-0 grow">{label}</div>
        <ChevronRightIcon
          aria-hidden="true"
          className="text-muted-foreground size-5 shrink-0 rtl:-scale-x-100"
        />
      </div>
    );
  }

  const Icon = opens === "file" ? FileIcon : GlobeIcon;
  const className = cn(BOX_CLASS, "relative", opens === "address" && "rounded-full");

  const inside = (
    <>
      <Icon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      <div className="font-code min-w-0 grow text-sm">{label}</div>
    </>
  );

  return href ? (
    <a
      className={cn(
        className,
        "press hover:bg-muted focus-visible:ring-ring/50 outline-none focus-visible:ring-3",
      )}
      dir="ltr"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      {inside}
      <ArrowUpRightIcon aria-hidden="true" className="size-4 shrink-0" />
    </a>
  ) : (
    <div className={cn(className, copy && "pe-12")} dir="ltr">
      {inside}
      {copy && <div className="absolute inset-e-2 top-2">{copy}</div>}
    </div>
  );
}

function Control({ kind, label, value, ...opening }: DrawingProps) {
  const { copy } = opening;

  switch (kind) {
    case "press":
      return (
        <div className="relative me-3 mb-4 max-w-full">
          <div className={cn(BOX_CLASS, "justify-center px-7 text-center")}>{label}</div>
          <PointerIcon
            aria-hidden="true"
            className="fill-background absolute -inset-e-3 -bottom-5 size-8 stroke-[1.5]"
          />
        </div>
      );
    case "keys":
      return <div className="flex flex-wrap gap-2">{label}</div>;
    case "open":
      return <Opens {...opening} label={label} />;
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
    default:
      return kind satisfies never;
  }
}

/** What's drawn on its own ground, which says it's a drawing: nothing there is pressed. */
export function PlaceDrawing({
  className,
  path,
  ...control
}: DrawingProps & { className?: string; path: React.ReactNode }) {
  return (
    <div
      className={cn(
        "bg-muted/50 flex w-fit max-w-full min-w-[min(100%,20rem)] flex-col items-start gap-3.5 rounded-xl border p-5",
        className,
      )}
      data-slot="product-place"
      translate="no"
    >
      {path && (
        <div className="text-muted-foreground flex max-w-full flex-wrap items-center gap-x-1 gap-y-0.5 text-sm wrap-anywhere">
          {path}
        </div>
      )}
      <Control {...control} />
    </div>
  );
}

export function PlaceKey({ children }: { children: React.ReactNode }) {
  return <Kbd className={KEY_CLASS}>{children}</Kbd>;
}

const WEB_ADDRESS = /^https?:\/\/\S+$/iu;

/**
 * The one thing people look for on a screen of the product nobody has a picture of: where it is, and
 * the button, the setting or the field. A drawing, except that an address opens and what people need
 * somewhere else can be copied.
 */
export function ProductPlace({
  canCopy = false,
  place: { kind, label, path, value = "" },
}: {
  canCopy?: boolean;
  place: Place;
}) {
  const opens = toOpened(label);
  const needed = kind === "open" && opens !== "page" ? label : value;

  return (
    <PlaceDrawing
      copy={canCopy && needed && <CopyCode code={needed} />}
      href={canCopy && kind === "open" && WEB_ADDRESS.test(label) ? label : undefined}
      kind={kind}
      label={
        kind === "keys" ? readKeys(label).map((key) => <PlaceKey key={key}>{key}</PlaceKey>) : label
      }
      opens={opens}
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
