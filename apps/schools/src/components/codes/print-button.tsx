"use client";

/** What the page shows as paper is what comes out. */
export function PrintButton({
  children,
  className,
}: {
  children: React.ReactNode;
  className: string;
}) {
  return (
    <button className={className} onClick={() => globalThis.print()} type="button">
      {children}
    </button>
  );
}
