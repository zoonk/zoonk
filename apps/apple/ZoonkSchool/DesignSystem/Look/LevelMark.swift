import SwiftUI
import ZoonkSchoolsAPI

/// Where a student is with a skill: an empty amber ring, a half full one, or a check.
struct LevelMark: View {
  typealias Level = SchoolSchemas.StudentSkill.LevelPayload

  let level: Level

  @ScaledMetric(relativeTo: .subheadline) private var side = 20.0

  var body: some View {
    Group {
      switch level {
      case .needsHand: Circle().strokeBorder(.warning, lineWidth: side * 0.15)
      case .gettingThere:
        Color.surface3
          .overlay(alignment: .bottom) { Color.success.frame(height: side / 2) }
          .clipShape(.circle)
      case .knows:
        Circle().fill(.success)
          .overlay {
            Image(systemName: "checkmark")
              .resizable().scaledToFit()
              .fontWeight(.heavy)
              .frame(width: side * 0.48, height: side * 0.48)
              .foregroundStyle(Color(.background))
          }
      case .unrecognized: Color.clear
      }
    }
    .frame(width: side, height: side)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: Self.name(of: level) ?? ""))
    .accessibilityHidden(Self.name(of: level) == nil)
  }

  static func name(of level: Level) -> String? {
    switch level {
    case .needsHand:
      String(
        localized: "Needs a hand", table: "Paths",
        comment: "[skill-level] A student got most of the last questions on a skill wrong.")
    case .gettingThere:
      String(
        localized: "Getting there", table: "Paths",
        comment: "[skill-level] A student got about half of the last questions on a skill right.")
    case .knows:
      String(
        localized: "Knows it", table: "Paths",
        comment: "[skill-level] A student got most of the last questions on a skill right.")
    case .unrecognized: nil
    }
  }
}

/// What the official curriculum, or an exam, calls a skill.
struct SkillCodes: View {
  let codes: [SchoolSchemas.SkillCode]

  var body: some View {
    FlowLayout(spacing: 8) {
      ForEach(codes, id: \.code) { one in
        Text(verbatim: one.code)
          .typeStyle(.small.monospaced())
          .foregroundStyle(.mutedForeground)
          .lineLimit(1)
      }
    }
  }
}
