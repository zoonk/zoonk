import SwiftUI

/// Main's `ExamSpeakingResult`: the task's estimate on every criterion it's rated on, then the
/// criterion to work on first; a task without an estimate says so.
@MainActor
struct ExamSpeakingSteps {
  typealias Grade = Components.Schemas.ExamSpeakingFeedback.CriteriaPayloadPayload

  struct Row: Identifiable {
    let criterion: Components.Schemas.SpeakingCriterion
    let grade: Grade?

    var id: String { criterion.key }
  }

  struct Graded: Identifiable {
    let criterion: Components.Schemas.SpeakingCriterion
    let grade: Grade

    var id: String { criterion.key }
  }

  let conversation: LanguageConversation
  let task: Components.Schemas.ExamSpeakingTask
  let feedback: Components.Schemas.ExamSpeakingFeedback?

  private var rows: [Row] {
    task.criteria.map { criterion in
      Row(criterion: criterion, grade: feedback?.criteria.first { $0.criterion == criterion.key })
    }
  }

  private var graded: [Graded] {
    rows.compactMap { row in row.grade.map { Graded(criterion: row.criterion, grade: $0) } }
  }

  var isGraded: Bool { feedback != nil && !graded.isEmpty }

  var steps: [ResultStep] {
    guard let feedback, !graded.isEmpty else {
      return [
        ResultStep(id: "noGrade") {
          Section {
            PageHeader(
              LocalizedStringResource(
                "This task has no estimate", table: "Voice", comment: "An ungraded exam task"))
          }
        }
      ]
    }

    var steps = [
      ResultStep(id: "criteria") {
        ExamCriteriaStep(
          conversation: conversation, task: task, feedback: feedback, rows: rows)
      }
    ]

    if let focus = graded.first(where: { $0.criterion.key == feedback.focus }) {
      steps.append(
        ResultStep(id: "focus", title: SpeakingWords.workOnThisFirst) {
          SpeakingFocusStep(
            name: speakingCriterionName(focus.criterion.key, officialName: focus.criterion.name),
            officialName: focus.criterion.name, language: conversation.targetLanguage,
            evidence: focus.grade.evidence, tip: focus.grade.tip)
        })
    }

    return steps
  }

  /// Main's `CriteriaDetails`: each criterion's estimate, evidence and tip.
  var details: some View {
    DetailsSheet(title: Text(SpeakingWords.byCriterion)) {
      ForEach(graded) { item in
        VStack(alignment: .leading, spacing: 4) {
          Text(
            "\(speakingCriterionName(item.criterion.key, officialName: item.criterion.name)) · \(SpeakingEstimateText.text(item.grade.estimate)) · \(ExamCriteriaStep.standingText(item.grade.standing, level: task.level) ?? "")",
            tableName: "Voice"
          )
          .typeWeight(.semibold)
          Text(item.criterion.name)
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
            .typesettingLanguage(.init(identifier: conversation.targetLanguage))
          Text(item.grade.evidence)
            .foregroundStyle(.mutedForeground)
          Text(item.grade.tip)
        }
      }
    }
  }
}

/// Main's exam task `CriteriaStep`: the task under its place in the paper, what its estimate
/// leaves out, and each criterion's estimate against the level.
private struct ExamCriteriaStep: View {
  let conversation: LanguageConversation
  let task: Components.Schemas.ExamSpeakingTask
  let feedback: Components.Schemas.ExamSpeakingFeedback
  let rows: [ExamSpeakingSteps.Row]

  var body: some View {
    let language = conversation.targetLanguage

    Section {
      VStack(alignment: .leading, spacing: 6) {
        PageHeader(
          Text(task.task.name).typesettingLanguage(.init(identifier: language)),
          chip: Chip(
            Text(
              "\(task.title)\u{00A0}· Task \(task.number) of \(task.taskCount)", tableName: "Voice",
              comment: "An exam task's place in its speaking paper")))

        ForEach(notes, id: \.self) { note in
          Text(note)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }
      }
    }

    Section {
      ForEach(rows) { row in
        let name = Text(speakingCriterionName(row.criterion.key, officialName: row.criterion.name))

        HStack(alignment: .firstTextBaseline, spacing: 12) {
          VStack(alignment: .leading, spacing: 2) {
            name
              .typeWeight(.medium)
              .layoutPart(.label, text: name)
            if speakingCriterionName(row.criterion.key, officialName: row.criterion.name)
              .lowercased() != row.criterion.name.lowercased()
            {
              Text(row.criterion.name)
                .typeStyle(.meta)
                .foregroundStyle(.mutedForeground)
                .typesettingLanguage(.init(identifier: language))
                .layoutPart(.note, text: Text(row.criterion.name))
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)

          if let grade = row.grade {
            estimate(grade, isFocus: row.criterion.key == feedback.focus)
          } else {
            let notRated = Text(
              "Not rated", tableName: "Voice", comment: "A criterion without an estimate")

            notRated
              .typeStyle(.body)
              .foregroundStyle(.mutedForeground)
              .layoutPart(.value, text: notRated)
          }
        }
        .layoutRow(.listGroup)
      }
    } footer: {
      SectionFooter {
        Text(
          "An estimate, not an official score.", tableName: "Voice",
          comment: "An exam task's estimate isn't official")
      }
    }
  }

  private var notes: [String] {
    var notes: [String] = []

    if let level = levelLine {
      notes.append(level)
    }

    if !feedback.heard {
      notes.append(
        String(
          localized: "You typed your replies, so this estimate leaves out how you sound.",
          table: "Voice", comment: "A speaking estimate from typed replies"))
    }

    if feedback.brief {
      notes.append(
        String(
          localized: "You didn't say much, so this estimate is rough.", table: "Voice",
          comment: "A speaking estimate from a short answer"))
    }

    return notes
  }

  /// Only when every criterion is a numbered band and the scales agree on the level's band.
  private var levelLine: String? {
    let bands = Set(task.criteria.map(\.levelBand))

    guard task.level != .unrecognized, task.criteria.allSatisfy({ $0.display == .band }),
      bands.count == 1,
      let band = bands.first, let band
    else {
      return nil
    }

    return String(
      localized: "On these scales, \(band) is the \(task.level.rawValue) level.", table: "Voice",
      comment: "Which band of the exam's scales is its level")
  }

  private func estimate(_ grade: ExamSpeakingSteps.Grade, isFocus: Bool) -> some View {
    let figure = Text(SpeakingEstimateText.text(grade.estimate))

    return VStack(alignment: .trailing, spacing: 4) {
      figure
        .typeWeight(.medium)
        .monospacedDigit()
        .layoutPart(.value, text: figure)
      if let standing = Self.standingText(grade.standing, level: task.level) {
        Text(standing)
          .typeStyle(.meta)
          .foregroundStyle(grade.standing == .at ? Color.successText : .mutedForeground)
      }
      if isFocus {
        Text("Focus", tableName: "Voice", comment: "The criterion to work on first").chip()
      }
    }
  }

  /// Main's `useStandingText`: where an estimate stands against the task's level.
  static func standingText(
    _ standing: ExamSpeakingSteps.Grade.StandingPayload,
    level: Components.Schemas.ExamSpeakingTask.LevelPayload
  ) -> String? {
    guard level != .unrecognized else { return nil }

    switch standing {
    case .unrecognized:
      return nil
    case .at:
      return String(
        localized: "At \(level.rawValue)", table: "Voice", comment: "An estimate at the level")
    case .near:
      return String(
        localized: "Near \(level.rawValue)", table: "Voice", comment: "An estimate near the level")
    case .below:
      return String(
        localized: "Below \(level.rawValue)", table: "Voice",
        comment: "An estimate below the level")
    }
  }
}

/// Main's `SpeakingMockResult`: the estimated band, each criterion's band, then the criterion to
/// work on first; a mock without a score says so.
@MainActor
struct SpeakingMockSteps {
  struct Grade {
    let key: String
    let low: Double
    let high: Double
    let evidence: String
    let tip: String
  }

  let conversation: LanguageConversation
  let feedback: Components.Schemas.LanguageSpeakingMockFeedback?

  var hasDetails: Bool { !(mock?.grades.isEmpty ?? true) }

  var isGraded: Bool { mock != nil }

  var steps: [ResultStep] {
    guard let mock else {
      return [
        ResultStep(id: "noScore") {
          Section {
            PageHeader(
              LocalizedStringResource(
                "This mock has no score", table: "Voice", comment: "An ungraded speaking mock"),
              supporting: Text(
                "Try another one when you're ready.", tableName: "Voice",
                comment: "Under an ungraded speaking mock"))
          }
        }
      ]
    }

    var steps = [
      ResultStep(id: "band") {
        SpeakingMockBandStep(
          conversation: conversation,
          band: Self.band(low: mock.overall.low, high: mock.overall.high),
          scale: mock.scale)
      }
    ]

    if !mock.grades.isEmpty {
      steps.append(
        ResultStep(id: "criteria", title: SpeakingWords.byCriterion) {
          SpeakingMockCriteriaStep(
            expected: mock.expected, grades: mock.grades, focus: mock.focus)
        })
    }

    if let focus = mock.grades.first(where: { $0.key == mock.focus }) {
      steps.append(
        ResultStep(id: "focus", title: SpeakingWords.workOnThisFirst) {
          SpeakingFocusStep(
            name: speakingCriterionName(focus.key, officialName: nil), officialName: nil,
            language: conversation.targetLanguage, evidence: focus.evidence, tip: focus.tip)
        })
    }

    return steps
  }

  /// Main's `CriteriaDetails`: each criterion's evidence and tip.
  var details: some View {
    DetailsSheet(title: Text(SpeakingWords.byCriterion)) {
      ForEach(mock?.grades ?? [], id: \.key) { grade in
        VStack(alignment: .leading, spacing: 4) {
          Text(speakingCriterionName(grade.key, officialName: nil))
            .typeWeight(.semibold)
          Text(grade.evidence)
            .foregroundStyle(.mutedForeground)
          Text(grade.tip)
        }
      }
    }
  }

  fileprivate var mock:
    (
      overall: (low: Double, high: Double), scale: String, expected: [String], grades: [Grade],
      focus: String
    )?
  {
    switch feedback {
    case .LanguageIeltsSpeakingMockFeedback(let feedback):
      (
        (feedback.overall.bandLow, feedback.overall.bandHigh),
        String(
          localized: "Estimated band, from 0 to 9", table: "Voice",
          comment: "The IELTS speaking mock's band scale"),
        Components.Schemas.LanguageIeltsSpeakingMockFeedback.CriteriaPayloadPayload
          .CriterionPayload.allCases.filter { $0 != .unrecognized }.map(\.rawValue),
        feedback.criteria.map {
          Grade(
            key: $0.criterion.rawValue, low: $0.bandLow, high: $0.bandHigh, evidence: $0.evidence,
            tip: $0.tip)
        },
        feedback.focus.rawValue
      )
    case .LanguageToeflSpeakingMockFeedback(let feedback):
      (
        (feedback.overall.bandLow, feedback.overall.bandHigh),
        String(
          localized: "Estimated band, from 1 to 6", table: "Voice",
          comment: "The TOEFL speaking mock's band scale"),
        Components.Schemas.LanguageToeflSpeakingMockFeedback.CriteriaPayloadPayload
          .CriterionPayload.allCases.filter { $0 != .unrecognized }.map(\.rawValue),
        feedback.criteria.map {
          Grade(
            key: $0.criterion.rawValue, low: $0.bandLow, high: $0.bandHigh, evidence: $0.evidence,
            tip: $0.tip)
        },
        feedback.focus.rawValue
      )
    case .LanguageSpeakingMockFeedbackUnknown, nil:
      nil
    }
  }

  static func band(low: Double, high: Double) -> String {
    let format = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(1)).locale(
      .appLanguage)
    return low == high
      ? low.formatted(format) : "\(low.formatted(format))–\(high.formatted(format))"
  }
}

/// Main's speaking mock `BandStep`: the mock's name over its estimated band, the band's scale, and
/// that it's an estimate.
private struct SpeakingMockBandStep: View {
  let conversation: LanguageConversation
  let band: String
  let scale: String

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 4) {
        Chip(ConversationTitle(conversation: conversation).text)
          .accessibilityHidden(true)
          .padding(.bottom, 8)
        Text(band)
          .typeStyle(.momentReadout)
          .accessibilityLabel(
            Text(
              "\(ConversationTitle(conversation: conversation).text) \(band)", tableName: "Voice",
              comment:
                "Spoken as a speaking mock's result title: its name, then its estimated band, as “IELTS speaking mock 6.0–6.5”."
            )
          )
          .resultStepTitle()
        Text(scale)
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
      .layoutBlock(.readout)
    } footer: {
      SectionFooter {
        Text(
          "An estimate from one short mock, not an official score.", tableName: "Voice",
          comment: "A speaking mock's band isn't official")
      }
    }
  }
}

/// Main's speaking mock `CriteriaStep`: each criterion the exam rates with its band, the focus
/// marked.
private struct SpeakingMockCriteriaStep: View {
  let expected: [String]
  let grades: [SpeakingMockSteps.Grade]
  let focus: String

  var body: some View {
    Section {
      PageHeader(
        SpeakingWords.byCriterion,
        supporting: expected.contains(where: { key in !grades.contains { $0.key == key } })
          ? Text(
            "You typed your replies, so this estimate leaves out how you sound.",
            tableName: "Voice", comment: "A speaking estimate from typed replies") : nil)
    }

    Section {
      ForEach(expected, id: \.self) { key in
        let name = Text(speakingCriterionName(key, officialName: nil))

        LabeledContent {
          Group {
            if let grade = grades.first(where: { $0.key == key }) {
              Text(SpeakingMockSteps.band(low: grade.low, high: grade.high))
                .typeWeight(.medium)
                .monospacedDigit()
            } else {
              Text("Not rated", tableName: "Voice", comment: "A criterion without an estimate")
            }
          }
          .layoutPart(.value)
        } label: {
          HStack(spacing: 8) {
            name
              .typeWeight(.medium)
              .layoutPart(.label, text: name)
            if key == focus {
              let chip = Text(
                "Focus", tableName: "Voice", comment: "The criterion to work on first")

              chip
                .chip()
                .layoutPart(.note, text: chip)
            }
          }
        }
        .layoutRow(.listGroup)
      }
    }
  }
}

/// Main's `FocusStep`: the criterion to work on first under its chip, what showed it, and a tip.
private struct SpeakingFocusStep: View {
  let name: String
  let officialName: String?
  let language: String
  let evidence: String
  let tip: String

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 6) {
        PageHeader(name, chip: Chip(Text(SpeakingWords.workOnThisFirst)))

        if let officialName, officialName.lowercased() != name.lowercased() {
          Text(officialName)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .typesettingLanguage(.init(identifier: language))
        }

        Text(evidence)
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
    }

    Section {
      RowLayout {
        Image(systemName: "lightbulb")
          .accessibilityHidden(true)
      } words: {
        Text(tip)
          .layoutPart(.label, text: Text(tip))
      } value: {
        EmptyView()
      }
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
    }
  }
}

private enum SpeakingWords {
  static let byCriterion = LocalizedStringResource(
    "By criterion", table: "Voice", comment: "A speaking mock's criteria")

  static let workOnThisFirst = LocalizedStringResource(
    "Work on this first", table: "Voice", comment: "The criterion to work on first")
}

/// Main's `useEstimateText`: the API reads the grade on its scale; this only formats it.
enum SpeakingEstimateText {
  static func text(_ estimate: Components.Schemas.SpeakingEstimate) -> String {
    let number = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(0...2)).locale(
      .appLanguage)

    switch estimate {
    case .SpeakingEstimateUnknown: return ""
    case .SpeakingLetterEstimate(let letter):
      return span(letter.high, letter.low)
    case .SpeakingPointsEstimate(let points):
      return String(
        localized:
          "\(span(points.low.formatted(number), points.high.formatted(number))) of \(points.max.formatted(number)) points",
        table: "Voice", comment: "An estimate in the points its bands give, of the line's most")
    case .SpeakingBandEstimate(let band):
      return String(
        localized:
          "\(span(band.low.formatted(number), band.high.formatted(number))) of \(band.max.formatted(number))",
        table: "Voice", comment: "An estimated band of the scale's highest")
    }
  }

  private static func span(_ low: String, _ high: String) -> String {
    low == high ? low : "\(low)–\(high)"
  }
}
