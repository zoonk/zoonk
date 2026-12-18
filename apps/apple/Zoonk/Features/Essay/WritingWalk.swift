import SwiftUI

/// A screen of a graded answer's walk: core's steps, then everything in one list.
enum WritingWalkScreen: String, Hashable {
  case score
  case fix
  case corrections
  case limit
  case short
  case zero
  case everything

  /// The screens a result walks through. A zeroed answer or one too short to grade ends on what to
  /// do, which holds the question and the text below it (main's `getWalkScreens`).
  static func screens(_ grade: WritingResult) -> [WritingWalkScreen] {
    let steps = grade.guide.steps.map { step -> WritingWalkScreen in
      switch step {
      case .score: .score
      case .fix: .fix
      case .corrections: .corrections
      case .limit: .limit
      case .short: .short
      case .zero: .zero
      }
    }

    return steps.last == .zero || steps.last == .short ? steps : steps + [.everything]
  }
}

/// A graded answer's feedback, one piece at a time: the score with one whole comment, the one change
/// that helps most, the corrections, then everything as rows that open in place (main's writing
/// walk). Each host puts its screens in `ResultSteps`.
@MainActor
struct WritingWalk {
  let grade: WritingResult
  let prompt: WritingPrompt
  let text: String
  var question: WritingQuestion?
  /// The answer before its rewrite, beside the score.
  var firstDraft: WritingResult?
  var goalId: String?
  /// Where the answer is kept, it can be written again from there.
  var rewritable = false
  let itemId: String
  let reported: FeedbackContext.WrittenScreen
  /// The rows the learner opened, kept above what a move or a resize draws again.
  @Binding var opened: Set<String>

  var screens: [WritingWalkScreen] { WritingWalkScreen.screens(grade) }

  /// The rows open when the answer is opened again: the one its next step works on, which for a
  /// criterion that only sums up the items is that criterion's own.
  nonisolated static func reopenedRows(_ grade: WritingResult) -> Set<String> {
    let focus = grade.isUmbrella ? grade.criteria.first : grade.focusCriterion
    return focus.map { [$0.rowKey] } ?? []
  }

  /// Each screen as a step, with the menu that skips to the last one on every screen before it.
  func steps(_ screens: [WritingWalkScreen]? = nil, prefix: String = "") -> [ResultStep] {
    let screens = screens ?? self.screens
    let last = screens.last.map { "\(prefix)\($0.rawValue)" }

    return screens.map { screen in
      let id = "\(prefix)\(screen.rawValue)"
      return ResultStep(id: id, layout: .page) {
        page(screen, allFeedback: id == last ? nil : last)
      }
    }
  }

  /// A screen in its own list, with the answer's menu.
  func page(_ screen: WritingWalkScreen, lead: AnyView? = nil, allFeedback: String?) -> some View {
    ZoonkList {
      if let lead {
        lead
      }

      WritingWalkScreenView(walk: self, screen: screen)
    }
    .writingOptions(itemId: itemId, screen: reported, allFeedback: allFeedback)
  }
}

extension View {
  /// The answer's menu, with "All feedback" where the walk has more screens before it.
  func writingOptions(
    itemId: String, screen: FeedbackContext.WrittenScreen, allFeedback: String?
  ) -> some View {
    modifier(WritingOptions(itemId: itemId, screen: screen, allFeedback: allFeedback))
  }
}

private struct WritingOptions: ViewModifier {
  @Environment(\.resultStepsGoTo) private var goTo

  let itemId: String
  let screen: FeedbackContext.WrittenScreen
  let allFeedback: String?

  func body(content: Content) -> some View {
    content.questionOptions(.written(itemId: itemId, screen: screen)) {
      if let allFeedback, let goTo {
        Button {
          goTo(allFeedback)
        } label: {
          Label {
            Text(WritingWalkWords.allFeedback)
          } icon: {
            Image(systemName: "list.bullet")
          }
        }
      }
    }
  }
}

enum WritingWalkWords {
  static var allFeedback: LocalizedStringResource {
    LocalizedStringResource(
      "All feedback", table: "Essay",
      comment:
        "The screen with every part of a written answer's feedback at once, and the menu item that skips to it."
    )
  }
}

private struct WritingWalkScreenView: View {
  let walk: WritingWalk
  let screen: WritingWalkScreen

  private var grade: WritingResult { walk.grade }

  var body: some View {
    switch screen {
    case .score:
      scoreScreen
    case .fix:
      fixScreen
    case .corrections:
      CorrectionsScreen(grade: grade)
    case .everything:
      everythingScreen
    case .limit, .short, .zero:
      ruleScreen
    }
  }

  /// The score, then one comment: what a criterion with full marks earned, or what the step is
  /// about.
  @ViewBuilder
  private var scoreScreen: some View {
    let comment = grade.guide.steps.lazy.compactMap { step -> WritingGuide.Comment? in
      if case .score(let comment) = step { comment } else { nil }
    }.first
    let criterion = comment.flatMap { comment in
      grade.criteria.first { $0.id == comment.criterionId }
    }

    if grade.hasScore {
      WritingReadoutSection(grade: grade, prompt: walk.prompt, firstDraft: walk.firstDraft)
    } else if let criterion {
      Section {
        VStack(alignment: .leading, spacing: 12) {
          PageHeader(criterion.name)
          CriterionStanding(level: criterion.level, score: nil)
        }
      }
    }

    if let criterion, let comment {
      Section {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          if comment.earned {
            StatusMark(status: .done)
          }

          Text(criterion.comment)
            .typeStyle(.reading)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .fixedSize(horizontal: false, vertical: true)
        .layoutBlock(.readout)
      }
    }
  }

  /// The one change that helps most: its criterion and where it stands, the step as an action, the
  /// learner's passage, what to do and how it could read. With no title, the criterion names it.
  @ViewBuilder
  private var fixScreen: some View {
    if let step = grade.nextStep, step.kind == .criterion {
      let criterion = grade.focusCriterion
      let labeled = step.title != nil && grade.criteria.count > 1

      Section {
        VStack(alignment: .leading, spacing: 24) {
          VStack(alignment: .leading, spacing: 12) {
            if labeled, let criterion {
              VStack(alignment: .leading, spacing: 6) {
                Text(criterion.name)
                  .typeStyle(.note)
                  .foregroundStyle(.mutedForeground)
                CriterionStanding(
                  level: criterion.level, score: WritingScore(grade: grade, criterion: criterion))
              }
              .accessibilityElement(children: .combine)
            }

            PageHeader(step.title ?? criterion?.name ?? "")
          }

          WritingFixBody(quote: step.quote, text: step.text, example: step.example)
        }
        .layoutBlock(.readout)
      }
    }
  }

  /// A rule's step: text past the line limit, or what to do when there's no grade to learn from. A
  /// zeroed answer or one too short to grade ends here, so the rest of the answer follows it.
  @ViewBuilder
  private var ruleScreen: some View {
    if let rule = WritingRule(grade: grade, lines: walk.prompt.lines) {
      Section {
        VStack(alignment: .leading, spacing: 24) {
          PageHeader(rule.title)
          WritingFixBody(text: rule.text, example: rule.example)
        }
        .layoutBlock(.readout)
      }

      if screen != .limit {
        Section {
          closingRows
        }
        .sectionSeparator(.top)
      }
    }
  }

  /// Everything at once, folded: the score, a row per criterion (or per item, where one criterion
  /// sums them up) that opens in place, then the corrections, the question and the text.
  @ViewBuilder
  private var everythingScreen: some View {
    if grade.hasScore {
      WritingReadoutSection(grade: grade, prompt: walk.prompt, firstDraft: walk.firstDraft)
    }

    Section {
      WritingCriterionRows(grade: grade, opened: walk.$opened)
      closingRows
    } header: {
      // With no score to lead with, VoiceOver starts the screen at its name, which isn't drawn.
      if !grade.hasScore {
        Text(WritingWalkWords.allFeedback)
          .resultStepTitle()
          .frame(width: 1, height: 1)
          .clipped()
      }
    }
    .sectionSeparator(.top)
  }

  private var closingRows: some View {
    WritingClosingRows(
      grade: grade, prompt: walk.prompt, text: walk.text, question: walk.question,
      goalId: walk.goalId, rewritable: walk.rewritable, opened: walk.$opened)
  }
}

private struct CorrectionsScreen: View {
  let grade: WritingResult

  @State private var showsAll = false

  var body: some View {
    Section {
      PageHeader(WritingCorrections.title) {
        Text(verbatim: WritingCorrections.count(grade))
          .typeStyle(.body)
          .monospacedDigit()
          .foregroundStyle(.mutedForeground)
      }

      WritingCorrectionList(
        errors: grade.errors, first: WritingCorrections.first, showsAll: $showsAll)
    }
  }
}

/// What a rule asks of the answer: fit the line limit, write more, or follow the rule that zeroed it.
private struct WritingRule {
  let title: String
  let text: String?
  let example: String?

  init?(grade: WritingResult, lines: Int?) {
    guard let step = grade.nextStep else { return nil }

    switch step.kind {
    case .limit:
      title =
        lines.map { String(localized: "Fit it in \(String($0)) lines", table: "Essay") }
        ?? String(localized: "Fit it in the line limit", table: "Essay")
      text =
        lines.map {
          String(
            localized: "Graders stop at line \(String($0)), so the rest isn’t read.",
            table: "Essay")
        }
        ?? String(
          localized: "Graders stop at the line limit, so the rest isn’t read.", table: "Essay")
      example = nil
    case .short:
      title = String(localized: "Write a longer answer", table: "Essay")
      text = String(
        localized: "This answer is too short to grade. Add more and send it again.",
        table: "Essay")
      example = nil
    case .zero:
      title =
        grade.zeroKind.map(Self.zeroTitle)
        ?? String(localized: "Answer the question asked", table: "Essay")
      text = step.text.isEmpty ? nil : step.text
      example = step.example
    case .criterion:
      return nil
    }
  }

  /// A zeroed answer's step, by the rule it broke: the one action, since the notice's rule shows on
  /// the screen before it (main's `useZeroStepTitle`).
  private static func zeroTitle(_ kind: WritingResult.ZeroKind) -> String {
    switch kind {
    case .blank:
      String(localized: "Write an answer", table: "Essay")
    case .offTopic:
      String(localized: "Answer the question asked", table: "Essay")
    case .wrongForm:
      String(
        localized: "Write it in the form asked", table: "Essay",
        comment:
          "The next step of a written answer zeroed for being in the wrong form, such as a list where an essay was asked."
      )
    case .tooFewLines:
      String(
        localized: "Reach the minimum length", table: "Essay",
        comment:
          "The next step of a written answer zeroed for being shorter than the exam's minimum number of lines."
      )
    case .copiedSupport:
      String(localized: "Use your own words", table: "Essay")
    case .identification:
      String(localized: "Leave out anything that identifies you", table: "Essay")
    }
  }
}

/// What to change, as the walk's fix screen and an opened row on the full feedback both draw it:
/// the learner's own passage on the amber rule, what to do, and how it could read on the blue one.
/// The example may be a sentence to add, so it's never drawn as the passage's replacement (main's
/// `WritingFixBody`).
struct WritingFixBody: View {
  enum Size {
    case screen
    case row
  }

  var quote: String?
  var text: String?
  var example: String?
  var size = Size.screen

  var body: some View {
    let style: TypeStyle = size == .screen ? .reading : .body

    if quote != nil || text?.isEmpty == false || example != nil {
      VStack(alignment: .leading, spacing: size == .screen ? 20 : 12) {
        if let quote {
          QuotedPassage(quote, accent: .warning, style: style)
        }

        if let text, !text.isEmpty {
          Text(text)
            .typeStyle(style)
        }

        if let example {
          VStack(alignment: .leading, spacing: 4) {
            Text(WritingLabels.exampleLabel)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
            Text(WritingLabels.exampleText(example))
              .typeStyle(style)
          }
          .padding(.leading, 12)
          .overlay(alignment: .leading) {
            Rectangle().fill(.success).frame(width: 2)
          }
          .accessibilityElement(children: .combine)
        }
      }
      // A list offers a row less than its wrapped lines need, which cuts them short.
      .fixedSize(horizontal: false, vertical: true)
    }
  }
}
