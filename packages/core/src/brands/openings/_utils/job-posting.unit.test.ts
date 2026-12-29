import { describe, expect, it } from "vitest";
import { readJobPosting } from "./job-posting";
import { findPostingLinks } from "./posting-links";

const now = new Date("2026-12-22T12:00:00.000Z");

function page(...declared: unknown[]) {
  return declared
    .map((item) => `<script type="application/ld+json">${JSON.stringify(item)}</script>`)
    .join("");
}

const job = {
  "@type": "JobPosting",
  description: "<p>You answer riders.</p><ul><li>Clear writing</li></ul>",
  jobLocation: {
    "@type": "Place",
    address: { addressCountry: { name: "Portugal" }, addressLocality: "Porto" },
  },
  title: "Support Mechanic",
};

function read(description: string) {
  return readJobPosting({ html: page({ ...job, description }), now })?.text;
}

describe(readJobPosting, () => {
  it("reads the title, the place, the facts and each line a job page declares", () => {
    const html = page({
      ...job,
      baseSalary: {
        currency: "eur",
        value: { maxValue: "32000", minValue: 28_000, unitText: "Year" },
      },
      datePosted: "2026-12-01T08:00:00Z",
      employmentType: ["Full-time"],
      validThrough: "2026-12-22",
    });

    expect(readJobPosting({ html, now })).toStrictEqual({
      facts: {
        closesOn: "2026-12-22",
        employment: "fullTime",
        pay: null,
        payCurrency: "EUR",
        payMax: 32_000,
        payMin: 28_000,
        payPeriod: "year",
        postedOn: "2026-12-01",
        workMode: null,
      },
      isExpired: false,
      place: "Porto, Portugal",
      text: "You answer riders.\nClear writing",
      title: "Support Mechanic",
    });
  });

  it("says nothing of a fact its data leaves open or writes in a way of its own", () => {
    const html = page({
      ...job,
      baseSalary: { currency: "EUR", value: { unitText: "DAY", value: 120 } },
      datePosted: "yesterday",
      employmentType: ["FULL_TIME", "PART_TIME"],
    });

    expect(Object.values(readJobPosting({ html, now })?.facts ?? {})).toStrictEqual(
      Array.from({ length: 9 }, () => null),
    );
  });

  it("says where a remote job takes people from, and when it stopped taking them", () => {
    const html = page({
      "@graph": [
        { "@type": "Organization", name: "Halden Bikes" },
        {
          ...job,
          applicantLocationRequirements: [{ name: "Spain" }, { name: "Portugal" }],
          jobLocationType: "TELECOMMUTE",
          validThrough: "2026-12-01",
        },
      ],
    });

    expect(readJobPosting({ html, now })).toMatchObject({
      isExpired: true,
      place: "Spain · Portugal",
    });
  });

  it("keeps the lines of a description whose markup was escaped, or that has none", () => {
    expect(read("&lt;p&gt;You answer riders.&lt;/p&gt;&lt;p&gt;Every day.&lt;/p&gt;")).toBe(
      "You answer riders.\nEvery day.",
    );

    expect(read("You answer riders.\nEvery day.")).toBe("You answer riders.\nEvery day.");
  });

  it("reads a page of unclosed tags in one pass", () => {
    const html = '<script type="application/ld+json">'.repeat(20_000);
    const description = "<".repeat(150_000);
    const started = performance.now();

    readJobPosting({ html, now });
    readJobPosting({ html: page({ ...job, description }), now });

    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("finds no single job on a list, a page without one or broken data", () => {
    const pages = [
      page(job, job),
      page({ "@type": "Article" }),
      "<script type='application/ld+json'>{",
    ];

    expect(pages.map((html) => readJobPosting({ html, now }))).toStrictEqual([null, null, null]);
  });
});

describe(findPostingLinks, () => {
  it("keeps each job once, on the site or a job board, and leaves the rest", () => {
    const links = [
      "https://halden.test/careers",
      "https://halden.test/careers/support-mechanic",
      "https://halden.test/careers/support-mechanic?from=menu",
      "https://halden.test/careers/benefits",
      "https://halden.test/blog/new-rack",
      "https://boards.greenhouse.io/halden/jobs/123",
      "https://boards.greenhouse.io/halden",
      "https://elsewhere.test/careers/other",
      "http://halden.test/careers/unsafe",
    ];

    expect(
      findPostingLinks({ jobsUrl: "https://halden.test/careers", limit: 10, links }),
    ).toStrictEqual([
      "https://halden.test/careers/support-mechanic",
      "https://boards.greenhouse.io/halden/jobs/123",
    ]);
  });

  it("keeps to one company's part of a job board", () => {
    const links = [
      "https://jobs.lever.co/halden/1",
      "https://jobs.lever.co/rival/2",
      "https://rival.recruitee.com/o/3",
    ];

    const jobsUrl = "https://jobs.lever.co/halden";

    expect(findPostingLinks({ jobsUrl, limit: 10, links })).toStrictEqual([links[0]]);
  });

  it("reads a page of endless links in one pass", () => {
    const links = Array.from({ length: 200_000 }, (_, id) => `https://halden.test/careers/${id}`);
    const started = performance.now();
    const found = findPostingLinks({ jobsUrl: "https://halden.test/careers", limit: 60, links });

    expect(found).toHaveLength(60);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
