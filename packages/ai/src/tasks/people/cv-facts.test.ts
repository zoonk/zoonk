import { describe, expect, it } from "vitest";
import { keepWhatCvSays } from "./cv-facts";
import { type CvReading } from "./read-cv";

const CV = `
Dana Whitlock, (937) 555-0148, dana@example.com
Miami Valley Hospital: Charge Nurse, March 2020 - Present. Leads 9 nurses.
Wright State University, 2011-15. Nursing, Bachelor of Science
github.com/danaw wa.me/19375550148 ０７５－５５５－０１２３ 937–555–0148
`;

const role = {
  endedMonth: null,
  endedYear: null,
  isCurrent: true,
  kind: "work",
  line: "Leads 9 nurses",
  placeName: "Miami Valley Hospital",
  startedMonth: 3,
  startedYear: 2020,
  title: "Charge Nurse",
} satisfies CvReading["roles"][number];

function keep(reading: Partial<CvReading>) {
  return keepWhatCvSays({
    cv: CV,
    reading: { links: [], projects: [], roles: [], skills: [], ...reading },
  });
}

describe(keepWhatCvSays, () => {
  it("drops a job, a skill and an address the CV never named", () => {
    const kept = keep({
      links: ["https://github.com/danaw", "https://linkedin.com/in/danaw"],
      roles: [role, { ...role, title: "Art Director" }, { ...role, placeName: "Apple" }],
      skills: ["Nursing", "Welding"],
    });

    expect(kept).toStrictEqual({
      links: ["https://github.com/danaw"],
      projects: [],
      roles: [role],
      skills: ["Nursing"],
    });
  });

  it("keeps a degree whose words stand apart in the file, with its years written short", () => {
    const degree = {
      ...role,
      endedYear: 2015,
      isCurrent: false,
      kind: "school" as const,
      line: null,
      placeName: "Wright State University",
      startedMonth: null,
      startedYear: 2011,
      title: "Bachelor of Science, Nursing",
    };

    expect(keep({ roles: [degree] }).roles).toStrictEqual([degree]);
  });

  it("takes off years, lines and skills that hold what the CV doesn't say, or a phone or an email", () => {
    const kept = keep({
      links: ["dana@example.com", "https://wa.me/19375550148"],
      roles: [
        { ...role, startedYear: 2018 },
        { ...role, line: "Leads 40 nurses" },
        { ...role, line: "Call (937) 555-0148" },
      ],
      skills: ["dana@example.com", "(937) 555-0148", "０７５－５５５－０１２３", "937–555–0148"],
    });

    expect(kept.links).toStrictEqual([]);
    expect(kept.skills).toStrictEqual([]);

    expect(kept.roles.map(({ line, startedYear }) => [line, startedYear])).toStrictEqual([
      ["Leads 9 nurses", null],
      [null, 2020],
      [null, 2020],
    ]);
  });
});
