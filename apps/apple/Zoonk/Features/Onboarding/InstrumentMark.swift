import SwiftUI

typealias InstrumentChoice = Components.Schemas.InstrumentChoice

extension [InstrumentChoice] {
  /// The ones a learner can pick: one newer than this version has no id it could save.
  var pickable: Self { filter { $0.id != .unrecognized } }
}

/// Main's `InstrumentMark`: the instrument drawn small, beside its name. SF Symbols has no violin,
/// trumpet, sax or flute, so all of them are main's own drawings, which look like one set.
struct InstrumentMark: View {
  private static let saxes: Set<Components.Schemas.InstrumentId> = [
    .altoSax, .sopranoSax, .tenorSax,
  ]

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  let instrument: InstrumentChoice
  /// The text beside it, whose size and growth it follows.
  var beside: TypeStyle = .rowTitle

  var body: some View {
    let side = beside.pointSize(dynamicTypeSize) * 1.4

    Canvas { context, size in
      context.scaleBy(x: size.width / 24, y: size.height / 24)

      for line in lines {
        context.stroke(
          Path(svg: line), with: .foreground,
          style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
      }
    }
    .frame(width: side, height: side)
    .accessibilityHidden(true)
  }

  private var lines: [String] {
    switch instrument.family {
    case .bowed:
      [
        "M12 2v9M10 4h4",
        "M12 9c-2.6 0-4 1.3-4 3 0 1.4 1 1.7 1 2.7S7 16.3 7 18.5C7 20.7 9.2 22 12 22s5-1.3 5-3.5-2-2.8-2-3.8 1-1.3 1-2.7c0-1.7-1.4-3-4-3Z",
        "M10.5 18h3",
      ]
    case .brass:
      [
        "M2 10h12c3 0 5.5-1.3 8-4v10c-2.5-2.7-5-4-8-4",
        "M14 12H7a3 3 0 0 0 0 6h6a3 3 0 0 0 3-3v-2.5", "M7 10V6M10.5 10V6M14 10V6",
      ]
    case .frets:
      [
        "m11.9 12.1 4.514-4.514",
        "M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z",
        "m6 16 2 2",
        "M8.23 9.85A3 3 0 0 1 11 8a5 5 0 0 1 5 5 3 3 0 0 1-1.85 2.77l-.92.38A2 2 0 0 0 12 18a4 4 0 0 1-4 4 6 6 0 0 1-6-6 4 4 0 0 1 4-4 2 2 0 0 0 1.85-1.23z",
      ]
    case .keys:
      [
        "M22 11.5A3.5 3.5 0 0 0 18.5 8a3.52 3.52 0 0 1-3.173-2A7 7 0 0 0 2 9v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2z",
        "M2 13h20", "M6 13v4M10 13v4M14 13v4M18 13v4",
      ]
    case .voice:
      [
        "m11 7.601-5.994 8.19a1 1 0 0 0 .1 1.298l.817.818a1 1 0 0 0 1.314.087L15.09 12",
        "M16.5 21.174C15.5 20.5 14.372 20 13 20c-2.058 0-3.928 2.356-6 2s-2.775-3.369-1.5-4.5",
        "M21 7a5 5 0 1 1-10 0a5 5 0 1 1 10 0",
      ]
    case .woodwind where Self.saxes.contains(instrument.id):
      [
        "M4 5h2.5C8.5 5 9 6 9 7.5V16a5 5 0 0 0 10 0v-5", "M13 7v9a1 1 0 0 0 2 0v-5h6",
        "M9 7.5C9 5 10 4 11 4s2 1 2 3",
      ]
    case .woodwind:
      [
        "M18.01 2.45l3.54 3.54a2 2 0 0 1 0 2.83L8.82 21.55a2 2 0 0 1-2.83 0L2.45 18.01a2 2 0 0 1 0-2.83L15.18 2.45a2 2 0 0 1 2.83 0Z",
        "M15.54 8.46h.01M12.71 11.29h.01M9.88 14.12h.01M7.05 16.95h.01",
      ]
    case .unrecognized:
      [
        "M9 18V5l12-2v13", "M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
        "M21 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
      ]
    }
  }
}

/// Main's `InstrumentRowPicker` on phones, from the card's Instrument row.
struct InstrumentChoicesSheet: View {
  let choices: [InstrumentChoice]
  let current: InstrumentChoice?
  /// False when it couldn't be saved.
  let pick: (InstrumentChoice) async -> Bool

  var body: some View {
    ChoicesSheet(
      title: Text(InstrumentWords.instrument),
      choices: choices.map { choice in
        .init(value: choice.id, title: Text(verbatim: choice.name), instrument: choice)
      },
      current: current?.id
    ) { id in
      guard let choice = choices.first(where: { $0.id == id }) else { return false }
      return await pick(choice)
    }
  }
}

/// The instruments to start on the screen for one we don't teach: enough to find a neighbor of what
/// the learner asked for; any other is one they can type.
struct InstrumentPicks: View {
  private static let offered = 8

  let choices: [InstrumentChoice]
  let pick: (InstrumentChoice) -> Void

  var body: some View {
    FlowLayout(spacing: 8) {
      ForEach(choices.prefix(Self.offered), id: \.id) { choice in
        Button {
          pick(choice)
        } label: {
          Label {
            Text(verbatim: choice.name)
          } icon: {
            InstrumentMark(instrument: choice, beside: .button)
          }
        }
        .buttonStyle(.outline)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Instruments", tableName: "Onboarding",
        comment: "VoiceOver: names a group of buttons, each an instrument the learner can start."))
  }
}

enum InstrumentWords {
  static let instrument = LocalizedStringResource(
    "Instrument", table: "Onboarding", comment: "Row with the instrument a goal teaches to play")
}

/// What a goal to play an instrument, or to sing, asks in place of what the learner knows: three
/// answers, since a learner who knows it well plays whole songs.
enum PlayedLevel {
  case notPlayed, played, sung

  init(_ instrument: InstrumentChoice?) {
    self = instrument.map { $0.family == .voice ? .sung : .played } ?? .notPlayed
  }

  init(_ instrument: CourseInstrument?) {
    self = instrument.map { $0.isSung ? .sung : .played } ?? .notPlayed
  }

  var question: LocalizedStringResource {
    switch self {
    case .notPlayed:
      LocalizedStringResource(
        "How much do you already know?", table: "Onboarding", comment: "Onboarding question")
    case .played:
      LocalizedStringResource(
        "Have you played before?", table: "Onboarding",
        comment: "Onboarding question, about the instrument the learner wants to play")
    case .sung:
      LocalizedStringResource(
        "Have you sung before?", table: "Onboarding",
        comment: "Onboarding question, for a learner who wants to sing")
    }
  }

  func label(_ level: OwnLevel) -> LocalizedStringResource {
    switch (self, level) {
    case (.notPlayed, _):
      level.label
    case (_, .none):
      LocalizedStringResource(
        "Never", table: "Onboarding",
        comment:
          "[played-level] An answer to “Have you played before?”, about an instrument or singing.")
    case (_, .basic):
      LocalizedStringResource(
        "A little", table: "Onboarding",
        comment:
          "[played-level] An answer to “Have you played before?”, about an instrument or singing.")
    case (.played, _):
      LocalizedStringResource(
        "I play whole songs", table: "Onboarding",
        comment: "[played-level] An answer to “Have you played before?”.")
    case (.sung, _):
      LocalizedStringResource(
        "I sing whole songs", table: "Onboarding",
        comment: "[played-level] An answer to “Have you sung before?”.")
    }
  }
}
