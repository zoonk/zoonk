/** Names of things to fill in by hand, each with its line. */
export function WriteIn({ fields }: { fields: string[] }) {
  return (
    <p data-slot="write-in">
      {fields.map((field) => (
        <span key={field}>{field}</span>
      ))}
    </p>
  );
}
