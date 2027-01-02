export type Codes = { code: string; label: string }[];

/** What the codes in the table above it stand for. */
export function CodeKey({ codes }: { codes: Codes }) {
  return (
    codes.length > 0 && (
      <ul data-slot="facts">
        {codes.map(({ code, label }) => (
          <li key={`${code}:${label}`}>
            <strong>{code}</strong> <span>{label}</span>
          </li>
        ))}
      </ul>
    )
  );
}
