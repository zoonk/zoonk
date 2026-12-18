import SwiftUI

/// Main's `MockResultPoints`: each test with its points and its minimum, said the same way whether
/// or not the mock reached it.
struct MockPointsSection: View {
  let points: MockPoints
  let total: MockScoreNotes.Total?
  var raw = false

  var body: some View {
    Section {
      MockTestRows(points: points, tests: points.tests, written: points.writtenRows)
      if let total {
        LabeledContent {
          Text(MockLabels.points(MockLabels.range(low: total.low, high: total.high), of: total.max))
            .monospacedDigit()
            .foregroundStyle(.primary)
        } label: {
          if raw {
            Text("Raw points", tableName: "Mock")
          } else {
            Text("The full exam", tableName: "Mock")
          }
        }
        .fontWeight(.semibold)
        .accessibilityElement(children: .combine)
      }
    } header: {
      SectionTitle(
        Text("By test", tableName: "Mock", comment: "Each test's points in a mock's result"))
    } footer: {
      SectionFooter {
        let lines =
          [points.projection].compactMap { $0 } + points.unjudged.map(\.line)

        if !lines.isEmpty {
          VStack(alignment: .leading, spacing: 4) {
            ForEach(lines, id: \.self) { Text($0) }
          }
        }
      }
    }
  }
}

struct MockObjectiveMeter: View {
  let earned: Double
  let max: Double
  let minimum: PointsMinimum?

  var body: some View {
    if earned >= 0, max > 0 {
      RangeBar(
        range: WritingRange(high: earned, low: earned), max: max,
        minimum: minimum.map { $0.unit == .percent ? $0.value / 100 * max : $0.value })
    }
  }
}

struct MockTestRows: View {
  let points: MockPoints
  let tests: [MockPoints.Test]
  let written: [WrittenPartPoints]
  var summary = false

  var body: some View {
    let first = summary ? written.first { $0.standing == .below } : nil
    if let first { MockWrittenRow(part: first) }
    ForEach(tests, id: \.name) { test in
      VStack(alignment: .leading, spacing: 8) {
        LabeledContent {
          Text(test.score)
            .monospacedDigit()
            .foregroundStyle(.primary)
        } label: {
          if let name = test.name {
            Text(name)
          } else if points.parts.isEmpty {
            Text("Objective test", tableName: "Plan")
          } else {
            Text(
              "Objective tests together", tableName: "Mock",
              comment: "A mock result's row for the exam's objective tests counted together")
          }

          if let requirement = test.requirement {
            // A Label here splits into two lines of the label, so the mark sits beside the words.
            HStack(alignment: .firstTextBaseline, spacing: 4) {
              if test.met == true {
                Image(systemName: "checkmark")
                  .accessibilityHidden(true)
              }

              FactSegments(requirement)
            }
            .foregroundStyle(.mutedForeground)
          }
        }
        if !written.isEmpty {
          MockObjectiveMeter(
            earned: test.projected ?? test.earned, max: test.max ?? test.asked,
            minimum: test.minimum)
        }
      }
      .accessibilityElement(children: .combine)
    }

    ForEach(written.filter { $0.name != first?.name }, id: \.name) { part in
      MockWrittenRow(part: part)
    }
  }
}

private struct MockWrittenRow: View {
  let part: WrittenPartPoints

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      LabeledContent {
        if let range = part.range, let max = part.max {
          Text(
            verbatim: WritingLabels.range(range, of: max, decimals: part.decimals, headline: true)
          )
          .monospacedDigit()
          .foregroundStyle(.primary)
        } else {
          let status =
            part.pending == true
            ? String(localized: "Awaiting grade", table: "Mock")
            : String(localized: "No points estimate yet", table: "Mock")
          FactSegments([status, part.minimum?.line].compactMap(\.self)).typeStyle(.note)
        }
      } label: {
        Text(part.name)
      }

      if let range = part.range, let max = part.max {
        RangeBar(range: range, max: max, minimum: part.minimumPoints)
        if part.standing == .below, let minimum = part.minimumPoints {
          MinimumLegend(
            Text(
              "Likely below the \(WritingLabels.points(minimum)) points needed", tableName: "Mock"))
        } else {
          WrittenStandingLine(part: part).typeStyle(.note)
        }
      }
    }
    .accessibilityElement(children: .combine)
  }
}

extension PointsMinimum {
  /// Main's `useMinimumLine`: the least a test asks for, said the same way whether or not the mock
  /// exam reached it.
  var line: String {
    String(
      localized: "Minimum: \(MockLabels.minimum(self))", table: "Mock",
      comment:
        "On a mock exam's result: the least points, like \"60\", or share, like \"40%\", an exam or one of its tests asks for to pass."
    )
  }
}

extension MockPoints {
  var projection: String? {
    guard let projected, let max, written?.isEmpty != false else { return nil }
    let estimate = MockLabels.number(projected.rounded())
    return String(
      localized:
        "About \(estimate) of \(MockLabels.number(max)) points on the whole exam.",
      table: "Mock", comment: "A half mock's points projected onto the whole exam")
  }
}

extension MockPoints.Test {
  var score: String {
    MockLabels.points(projected?.rounded() ?? earned, of: max ?? asked)
  }

  var scorePercent: Double {
    asked > 0 ? earned / asked * 100 : 0
  }

  var requirement: [String]? {
    let lines = [
      minimum?.line,
      qualifying
        ? String(
          localized: "Doesn’t count toward the total", table: "Mock",
          comment: "A qualifying test that only has to reach its minimum")
        : nil,
    ].compactMap { $0 }

    return lines.isEmpty ? nil : lines
  }

}

extension MockPoints.Unjudged {
  var line: String {
    switch (name, minimum.unit) {
    case (nil, .percent):
      String(
        localized:
          "The objective tests together need \(MockLabels.minimum(minimum)) of their points, and this mock exam doesn’t have them all.",
        table: "Mock", comment: "A minimum share of points this mock couldn't check")
    case (nil, .points):
      String(
        localized:
          "The objective tests together need \(MockLabels.points(minimum.value)), and this mock exam doesn’t have them all.",
        table: "Mock",
        comment: "A minimum this mock couldn't check; the argument is like '60 points'")
    case (let name?, .percent):
      String(
        localized:
          "\(name) needs \(MockLabels.minimum(minimum)) of its points and isn’t in this mock exam.",
        table: "Mock", comment: "A test's minimum share of points this mock couldn't check")
    case (let name?, .points):
      String(
        localized: "\(name) needs \(MockLabels.points(minimum.value)) and isn’t in this mock exam.",
        table: "Mock",
        comment: "A test's minimum this mock couldn't check; the second argument is like '8 points'"
      )
    }
  }
}
