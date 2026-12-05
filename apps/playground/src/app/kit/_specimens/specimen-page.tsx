export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <h2 className="text-label">{children}</h2>;
}

/** A page's column, for a piece that sits in one. */
export function SpecimenPage({ children }: { children: React.ReactNode }) {
  return <div className="max-w-column mx-auto flex w-full flex-col gap-6 p-6">{children}</div>;
}
