import SwiftUI

struct LanguageLevelBar: View {
  enum Value {
    case range(LevelRange?)
    case estimate(Double)
  }

  nonisolated static let bands = ["A1", "A2", "B1", "B2", "C1", "C2"]
  let value: Value
  var start: String?

  static func share(_ score: Double) -> Double {
    score >= Double(bands.count - 1) ? 1 : (score + 0.5) / Double(bands.count)
  }

  var body: some View {
    ZStack {
      MeterParts(parts: Self.bands.indices.map { MeterParts.Part(fill: fill($0)) })
      if let start {
        HStack(spacing: 2) {
          ForEach(Self.bands, id: \.self) { band in
            Group {
              if band == start {
                Text(verbatim: start)
                  .font(.caption.monospaced().weight(.medium))
                  .lineLimit(1)
                  .minimumScaleFactor(0.6)
                  .padding(.horizontal, 6)
                  .padding(.vertical, 2)
                  .foregroundStyle(.background)
                  .background(Color.primary, in: Capsule())
              } else {
                Color.clear.frame(height: 0)
              }
            }
            .frame(maxWidth: .infinity)
          }
        }
      }
    }
    .accessibilityHidden(true)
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
  var stacked = false
  var start: (skill: String, level: String)?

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
  }

  private let skills: [LevelTest.Skill] = [.reading, .listening]

  @ViewBuilder
  private func row(_ skill: LevelTest.Skill) -> some View {
    let range = ranges?[skill.rawValue]

    let starts = range != nil && start?.skill == skill.rawValue
    let name = Text(verbatim: languageSkillName(skill.rawValue))
      .typeStyle(.meta.weight(.medium))
      .accessibilityLabel(
        Text(
          verbatim: [
            languageSkillName(skill.rawValue),
            range.map(PlacementTestCopy.spokenRange) ?? String(localized: TestCopy.notTested),
            starts ? startDescription(skill) : nil,
          ].compactMap(\.self).joinedFacts()))

    if stacked { name.gridCellColumns(2).padding(.top, 8) }
    GridRow {
      if !stacked { name.gridColumnAlignment(.leading) }
      LanguageLevelBar(value: .range(range), start: starts ? start?.level : nil)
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

  private func startDescription(_ skill: LevelTest.Skill) -> String {
    skill == .reading
      ? String(localized: "Your reading answers set the starting level.", table: "Onboarding")
      : String(localized: "Your listening answers set the starting level.", table: "Onboarding")
  }
}
