export type Fact = { label: string; value: string };

/** What's worth finding at a glance, each beside its name. */
export function Facts({ facts }: { facts: Fact[] }) {
  if (facts.length === 0) {
    return null;
  }

  return (
    <ul data-slot="facts">
      {facts.map(({ label, value }) => (
        <li key={label}>
          <span>{label}</span> <strong>{value}</strong>
        </li>
      ))}
    </ul>
  );
}
