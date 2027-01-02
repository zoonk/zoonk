export type School = {
  /** A data URL. */
  crest?: string;
  name: string;
};

export function SchoolHeader({ details, school }: { details: string[]; school: School }) {
  return (
    <header data-slot="school-header">
      {/* oxlint-disable-next-line next/no-img-element -- Paper has no image service. */}
      {school.crest && <img alt="" src={school.crest} />}
      <p>
        <strong>{school.name}</strong>
        {details.map((detail) => (
          <span key={detail}>{detail}</span>
        ))}
      </p>
    </header>
  );
}
