import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, test } from "vitest";
import {
  FORMATTING_MODULE,
  corePurityViolations,
  formattingViolations,
} from "./formatting-rules.mts";

const formats = [
  "DateFormatter()",
  "Foundation.DateFormatter.localizedString(from: date, dateStyle: .short, timeStyle: .short)",
  "date.formatted(.dateTime.month(.wide))",
  "date.formatted(\n .studyDay.day())",
  "Date.FormatStyle(date: .long)",
  "DateComponentsFormatter()",
  "Duration.UnitsFormatStyle()",
  "RelativeDateTimeFormatter()",
  "MeasurementFormatter()",
  "duration.formatted(.units(allowed: [.minutes]))",
  "duration.formatted(.time(pattern: .minuteSecond))",
  "date.formatted(date: .abbreviated, time: .omitted)",
  "Text(date, style: .relative)",
  "Text(timerInterval: start...end)",
];

describe("centralized native formatting", () => {
  it.each(formats)("reports %s outside the module", (source) => {
    expect(
      formattingViolations(`import Foundation\n${source}`, "Features/Screen.swift"),
    ).toStrictEqual([expect.objectContaining({ file: "Features/Screen.swift", line: 2 })]);
  });

  it("allows shared helpers, unrelated format styles, parsing and comments", () => {
    expect(
      formattingViolations(
        `
// DateFormatter()
/* date.formatted(.dateTime) */
PlanDate.longDay(day, today: today)
value.formatted(.percent)
names.formatted(.list(type: .and))
Text(aimName: aim, style: style, legibility: legibility)
Date(iso8601String: wire)
`,
        "Features/Screen.swift",
      ),
    ).toStrictEqual([]);
  });

  it("does not exempt another file with the module's basename", () => {
    expect(formattingViolations("DateFormatter()", "Other/PlanModels.swift")).toHaveLength(1);
  });
});

test("ignores literal examples while checking Swift interpolations and preserving line numbers", () => {
  const source = String.raw`let label = "DateFormatter()"
let raw = #"date.formatted(.dateTime)"#
let text = "Day: \(date.formatted(.dateTime.month(.wide)))"
/* outer /* DateFormatter() */ still a comment */
`;

  expect(formattingViolations(source, "Screen.swift")).toStrictEqual([
    expect.objectContaining({ line: 3 }),
  ]);
});

const missedFormats = [
  "Text(date, format: .dateTime.month(.wide))",
  String.raw`Text("\(duration, format: .units(allowed: [.minutes]))")`,
  'String(format: "%02d:%02d", minutes, seconds)',
  'String(format: "%d min", minutes)',
  "calendar.weekdaySymbols",
  "DateIntervalFormatter()",
  "range.formatted(.interval.day())",
  "duration.formatted(.components(style: .abbreviated))",
];

describe("formatting rule fixtures", () => {
  it.each(missedFormats)("reports the missed form %s", (source) => {
    expect(formattingViolations(source, "Screen.swift")).toHaveLength(1);
    expect(formattingViolations(source, FORMATTING_MODULE)).toHaveLength(0);
  });
});

test("the CLI reports warnings but fails for errors and allows the shared module", () => {
  const temporary = mkdtempSync(path.join(tmpdir(), "native-formatting-"));

  try {
    mkdirSync(path.join(temporary, "scripts"));
    mkdirSync(path.join(temporary, "Zoonk"));
    mkdirSync(path.join(temporary, "ZoonkShared/DesignSystem"), { recursive: true });
    const checker = path.join(temporary, "scripts/check-formatting.mts");
    const rules = path.join(temporary, "scripts/formatting-rules.mts");
    const source = readFileSync(new URL("formatting-rules.mts", import.meta.url), "utf8");
    writeFileSync(checker, readFileSync(new URL("check-formatting.mts", import.meta.url)));

    writeFileSync(
      path.join(temporary, "scripts/app-sources.mts"),
      readFileSync(new URL("app-sources.mts", import.meta.url)),
    );

    const severity = /[=] "(?:warning|error)";/u;
    writeFileSync(rules, source.replace(severity, '= "warning";'));
    writeFileSync(path.join(temporary, "Zoonk/Screen.swift"), "DateFormatter()");

    expect(spawnSync(process.execPath, [checker]).status).toBe(0);

    writeFileSync(rules, source.replace(severity, '= "error";'));

    expect(spawnSync(process.execPath, [checker]).status).toBe(1);

    rmSync(path.join(temporary, "Zoonk/Screen.swift"));
    writeFileSync(path.join(temporary, "ZoonkShared", FORMATTING_MODULE), "DateFormatter()");

    expect(spawnSync(process.execPath, [checker]).status).toBe(0);
  } finally {
    rmSync(temporary, { force: true, recursive: true });
  }
});

const wireAndUntypedForms = [
  'String(format: "%04d-%02d-%02d", year, month, day)',

  "count.formatted()",
  "date.formatted(.iso8601)",
  "Date.ISO8601FormatStyle(timeZone: .gmt).year().month().day().parse(day)",
  "Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true))",
  "ISO8601DateFormatter().date(from: wire)",
];

describe("formatting scope and wire values", () => {
  it.each(wireAndUntypedForms)("allows wire or untyped form %s", (source) => {
    expect(formattingViolations(source, "Screen.swift")).toHaveLength(0);
  });

  it.each([
    'String(format: "%02d–%02d", start, end)',
    "TimeZone(identifier: id)?.localizedName(for: .generic, locale: .current)",
  ])("reports the shown range or zone on its call line: %s", (source) => {
    expect(
      formattingViolations(`func shown() -> String {\n  ${source}\n}`, "Screen.swift"),
    ).toStrictEqual([expect.objectContaining({ line: 2 })]);

    expect(formattingViolations(source, FORMATTING_MODULE)).toHaveLength(0);
  });

  it("reports a typed date rendering rather than its parameter declaration", () => {
    const source = `private func completedOnText(_ style: Date.FormatStyle) -> String {
  studyDate(completedOn)?.formatted(style) ?? completedOn
}
func number(_ style: FloatingPointFormatStyle<Double>) -> String {
  value.formatted(style)
}`;

    expect(formattingViolations(source, "Screen.swift")).toStrictEqual([
      expect.objectContaining({ call: ".formatted(style)", line: 2 }),
    ]);
  });

  it("keeps the shared studyDay style definition and wire clock reported", () => {
    const source = `extension FormatStyle where Self == Date.FormatStyle {
  static var studyDay: Date.FormatStyle {
    var style = Date.FormatStyle(timeZone: .gmt)
  }
}
return String(format: "%02d:%02d", minutes / 60, minutes % 60)`;

    const expectedSites = 4;

    expect(formattingViolations(source, "Screen.swift")).toHaveLength(expectedSites);
  });
});

describe("ZoonkCore purity rules", () => {
  it.each([
    "import AppKit",
    "import SwiftUI",
    "import UIKit",
    "import Charts",
    "import WebKit",
    "import StoreKit",
    "import ZoonkAPI",
    'LocalizedStringResource("Hello", table: "App")',
    'let title: LocalizedStringResource = "Save"',
    'String(localized: "Hello", table: "App")',
    "let locale = Locale.current",
    "let tz = TimeZone.autoupdatingCurrent",
    "func day(in zone: TimeZone = .current) {}",
    "let cal = Calendar.current",
    "let lang = Bundle.main.preferredLocalizations",
    "let defaults = UserDefaults.standard",
    "let defaults: UserDefaults = .standard",
    "URLSession.shared",
    "URL.cachesDirectory",
  ])("rejects %s inside ZoonkCore/Sources", (source) => {
    expect(corePurityViolations(source, "ZoonkCore/Example.swift")).toStrictEqual([
      expect.objectContaining({ file: "ZoonkCore/Example.swift", line: 1 }),
    ]);
  });

  it("allows Foundation, Observation, explicit locales, and comments", () => {
    const source = `import Foundation
import Observation
// import SwiftUI
// Locale.current
let text = "Bundle.main"
func format(locale: Locale, timeZone: TimeZone) -> String {
  locale.identifier + timeZone.identifier
}`;

    expect(corePurityViolations(source, "ZoonkCore/Example.swift")).toStrictEqual([]);
  });
});
