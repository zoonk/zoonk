/** What's known about one record, a name and a value to a line. */
export function FactList({ facts }: { facts: { name: string; value: React.ReactNode }[] }) {
  return (
    <dl className="flex flex-col text-sm">
      {facts.map(({ name, value }) => (
        <div className="flex gap-6 border-t py-3 first:border-t-0 first:pt-0" key={name}>
          <dt className="text-muted-foreground w-24 shrink-0">{name}</dt>
          <dd className="min-w-0 font-medium wrap-anywhere whitespace-pre-line">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
