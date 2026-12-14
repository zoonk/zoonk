import SwiftUI

struct LanguageLevelBar: View {
  enum Value {
    case range(LevelRange?)
    case estimate(Double)
  }

  nonisolated static let bands = ["A1", "A2", "B1", "B2", "C1", "C2"]
  let value: Value

  static func share(_ score: Double) -> Double {
    score >= Double(bands.count - 1) ? 1 : (score + 0.5) / Double(bands.count)
  }

  var body: some View {
    MeterParts(parts: Self.bands.indices.map { MeterParts.Part(fill: fill($0)) })
  }

  private func fill(_ band: Int) -> MeterParts.Part.Fill {
    switch value {
    case .estimate(let score):
      return .share(min(1, max(0, Self.share(score) * Double(Self.bands.count) - Double(band))))
    case .range(let range):
      guard let range, let low = Self.bands.firstIndex(of: range.low),
        let high = Self.bands.firstIndex(of: range.high)
      else { return .track }
      if band < low { return .color(.success) }
      return band <= high ? .current : .track
    }
  }
}

struct LanguageLevelRanges: View {
  let ranges: [String: LevelRange]?
  var captioned = false
  var stacked = false

  var body: some View {
    Grid(horizontalSpacing: 16, verticalSpacing: 0) { rows }
  }

  @ViewBuilder var rows: some View {
    ForEach(Array(skills.enumerated()), id: \.element) { index, skill in
      if index > 0 {
        RowDivider()
      }

      row(skill)
    }

    // The caption under the rows is about every row: right under the last one, it would
    // read as that row's own line.
    if captioned {
      RowDivider()
    }
  }

  private let skills: [LevelTest.Skill] = [.reading, .listening]

  @ViewBuilder
  private func row(_ skill: LevelTest.Skill) -> some View {
    let range = ranges?[skill.rawValue]

    let name = Text(verbatim: languageSkillName(skill.rawValue))
      .typeStyle(.meta.weight(.medium))
      .accessibilityLabel(
        range.map { Text(PlacementTestCopy.skillRange(skill, $0)) }
          ?? Text(
            verbatim: [languageSkillName(skill.rawValue), String(localized: TestCopy.notTested)]
              .joinedFacts()))

    if stacked { name.gridCellColumns(2).padding(.top, 8) }
    GridRow {
      if !stacked { name.gridColumnAlignment(.leading) }
      LanguageLevelBar(value: .range(range))
        .frame(minHeight: 44)
        .frame(minWidth: 32, maxWidth: .infinity)

      if let range {
        Text(verbatim: range.shown)
          .typeStyle(.note.weight(.medium))
          .monospacedDigit()
          .fixedSize()
          .gridColumnAlignment(.trailing)
          .accessibilityHidden(true)
      } else {
        Text(TestCopy.notTested)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .fixedSize()
          .gridColumnAlignment(.trailing)
          .accessibilityHidden(true)
      }
    }
  }
}
