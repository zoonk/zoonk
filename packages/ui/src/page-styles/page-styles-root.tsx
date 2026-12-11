"use client";

import { usePathname, useSearchParams, useServerInsertedHTML } from "next/navigation";
import { type ReactNode, Suspense, createContext, use, useRef } from "react";
import { useFirstValue } from "../hooks/use-first-value";
import { fullStylesReady } from "./full-styles";

type Picked = { file: string | null };
type Sheets = { FULL_SHEET: string; PAGE_SHEETS: Record<string, string> };

const PickedContext = createContext<Picked | null>(null);

function isSheets(value: unknown): value is Sheets {
  return (
    typeof value === "object" &&
    value !== null &&
    "FULL_SHEET" in value &&
    typeof value.FULL_SHEET === "string" &&
    "PAGE_SHEETS" in value &&
    typeof value.PAGE_SHEETS === "object"
  );
}

/** The build's sheets. Only the server reads them, so no page's sheet address reaches the browser's code. */
function readSheets(): Sheets | null {
  if (typeof window !== "undefined") {
    return null;
  }

  // oxlint-disable-next-line typescript/no-require-imports, typescript/no-var-requires, unicorn/prefer-module -- A static import would put every page's sheet address in the browser's bundle too.
  const sheets: unknown = require("#page-styles");
  return isSheets(sheets) ? sheets : null;
}

/**
 * Appends every screen's sheet once the page's own has loaded: the parser runs a script after a
 * stylesheet only then. It goes last, so with both in place each rule wins as it would in the full
 * sheet alone. Its outcome is kept from the start, so a tap after it failed doesn't wait for an event
 * already gone.
 */
function loadFullScript(full: string) {
  return `(function(){var d=document;if(d.querySelector('link[data-page-styles="full"]'))return;var l=d.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(full)};l.fetchPriority="low";l.dataset.pageStyles="full";window.zoonkFullStyles=new Promise(function(r){l.onload=function(){r(true)};l.onerror=function(){r(false)}});d.head.appendChild(l)})()`;
}

function PageStylesLinks({ picked }: { picked: Picked }) {
  const flushed = useRef(false);

  useServerInsertedHTML(() => {
    const sheets = readSheets();

    // The root layout always names its file, so a flush with none is a resumed stream: the head
    // already holds the sheets, and another link there would hold the streamed content.
    if (flushed.current || !sheets || !picked.file) {
      return null;
    }

    flushed.current = true;
    const page = sheets.PAGE_SHEETS[picked.file] ?? sheets.FULL_SHEET;

    if (page === sheets.FULL_SHEET) {
      return <link data-page-styles="full" href={page} rel="stylesheet" />;
    }

    return (
      <>
        <link data-page-styles="page" href={page} rel="stylesheet" />
        <script
          // oxlint-disable-next-line react/no-danger -- Our own fixed script, with our sheet's address.
          dangerouslySetInnerHTML={{ __html: loadFullScript(sheets.FULL_SHEET) }}
        />
      </>
    );
  });

  return null;
}

function FullStyles({ destination }: { destination: string }) {
  if (!use(fullStylesReady())) {
    // Every screen's sheet failed: the next page opens as a document, which brings its own sheet.
    globalThis.location.assign(destination);
  }

  return null;
}

/** A page shown after the first one may use any screen's classes, so it waits for every screen's sheet. */
function FullStylesOnNavigation() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const first = useFirstValue(pathname);

  return pathname === first ? null : (
    <FullStyles destination={search ? `${pathname}?${search}` : pathname} />
  );
}

/**
 * Wraps a root layout's body. On a hard load the page blocks only on its own sheet, named by its
 * `<PageStyles>`, and every screen's sheet loads behind it; what shows after that first page waits
 * for every screen's sheet.
 */
export function PageStylesRoot({ children }: { children: ReactNode }) {
  const picked: Picked = { file: null };

  return (
    <PickedContext value={picked}>
      <PageStylesLinks picked={picked} />
      {children}
      <Suspense fallback={null}>
        <FullStylesOnNavigation />
      </Suspense>
    </PickedContext>
  );
}

/** The deepest file names the sheet: a page's, over the layouts around it, its own folder's included. */
function depth(file: string | null) {
  if (!file) {
    return -1;
  }

  return file.split("/").length * 2 + (file.endsWith("/page.tsx") ? 1 : 0);
}

/**
 * Names the page or layout file it sits in, so a hard load of it blocks only on the sheet the build
 * made for that file. It must render with the page's shell, outside any `Suspense`. In the root
 * layout it names every screen's sheet, for a page that has none of its own.
 */
export function PageStyles({ file }: { file: string }) {
  const picked = use(PickedContext);

  if (typeof window === "undefined" && picked && depth(file) >= depth(picked.file)) {
    picked.file = file;
  }

  return null;
}
