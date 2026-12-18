import SwiftUI

struct ActivityStepView: View {
  /// The typed answer, which the lesson keeps in sight over its verdict once checked.
  static let answerId = "activity-answer"

  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.isPaneSplit) private var isPaneSplit

  let step: LessonStep
  let content: ActivityStepContent
  let context: LessonStepContext
  let part: LessonStepPart

  private var answer: ActivityAnswer? {
    if case .activity(let answer) = context.answer {
      return answer
    }

    return nil
  }

  /// On a spread, a canvas the question asks about sits under its prompt, and the learner's page
  /// holds the question and its answer. An interaction's canvas is the answer, so it stays there.
  private var isCanvasOnScreen: Bool {
    if case .interaction = content.check {
      return false
    }

    return isPaneSplit
  }

  var body: some View {
    switch part {
    case .screen:
      if let badge = activityRenderers.renderer(for: content.template)?.badge?.badge(for: content),
        badge.isShown(over: content.prompt)
      {
        Chip(Text(badge.title), systemImage: badge.systemImage)
      }

      LessonQuestionText(text: content.prompt)
      LessonPictureView(
        image: step.image, alt: step.picture?.alt, isPending: step.imagePending, asks: true)

      if isCanvasOnScreen {
        canvas
      }
    case .turn:
      turn
    }
  }

  /// The question keeps its place through a fold, so a number half typed ("0,") stays as it is.
  @ViewBuilder
  private var turn: some View {
    let checkLeads =
      !isCanvasOnScreen
      && activityRenderers.renderer(for: content.template)?.showsCheckFirst(content) == true

    if checkLeads {
      checkArea
    }

    if !isCanvasOnScreen {
      canvas
    }

    if !checkLeads {
      checkArea
    }

    if step.isSituationRule {
      ruleResult
    }
  }

  /// Main's `SituationRuleResult`: what each picked part of the learner's rule gives, shown as the
  /// sentence is built; "Not now" moves on without one.
  @ViewBuilder
  private var ruleResult: some View {
    let ids = (context.answer ?? step.prefilledRule).flatMap {
      if case .activity(let rule) = $0 { rule.ids } else { nil }
    }

    if let fields = try? content.fields(as: SlotsFields.self) {
      let cards = fields.slots.compactMap { $0.picked(in: ids ?? []) }

      VStack(alignment: .leading, spacing: 12) {
        ForEach(cards) { card in
          RuleReadout(text: card.why)
        }
      }
      .announcesStatus(cards.map { LessonRichText.spoken($0.why) }.joinedSentences())
    }

    if let moveOn = context.moveOn {
      RuleNotNow { moveOn() }
    }
  }

  @ViewBuilder
  private var canvas: some View {
    let canvasContext = ActivityCanvasContext(
      template: content.template, payload: content.payload, check: content.check,
      phase: context.result.map { .checked(isCorrect: $0.isCorrect) } ?? .answering,
      answer: answer,
      setAnswer: { value in
        if !context.isLocked {
          context.select(value.map(LessonAnswer.activity))
        }
      },
      complete: { value in
        if !context.isLocked {
          context.complete(.activity(value))
        }
      }, data: content.data, baseMap: content.baseMap, roundedAnswer: content.roundedAnswer,
      codeLanguage: content.codeLanguage, situation: content.situation)

    // As on main, nothing on the canvas answers (taps, menus, number keys) until a required
    // picture is drawn.
    Group {
      if let renderer = activityRenderers.renderer(for: content.template) {
        renderer.canvas(canvasContext)
      }
    }
    .disabled(context.waitsForPicture)
  }

  @ViewBuilder
  private var checkArea: some View {
    switch content.check {
    case .choice(let question, let options, _, _):
      LessonRichText(question)
        .typeStyle(.body.weight(.semibold))
      // A situation's move stays picked once made, never marked right or wrong.
      let situated = content.situation != nil

      LessonOptionList(
        options: options.map {
          LessonOption(
            id: $0.id, text: $0.text, detail: LessonOption.lastMove($0.id, context: context),
            isCorrect: $0.isCorrect)
        },
        selectedId: answer?.optionId,
        isChecked: context.result != nil && !situated,
        isLocked: context.isLocked || (situated && context.result != nil)
      ) { context.select(.activity(.choice(optionId: $0))) }
    case .numeric:
      if activityRenderers.renderer(for: content.template)?.answersOnCanvas != true {
        numericQuestion
      }
    case .interaction:
      EmptyView()
    }
  }

  @ViewBuilder
  private var numericQuestion: some View {
    if case .numeric(let question, let expected, let tolerance, let unit, _, _, _) = content.check {
      LessonRichText(question)
        .typeStyle(.body.weight(.semibold))
      NumericAnswerField(
        question: question, value: answer?.number, expected: expected, tolerance: tolerance,
        unit: unit, rule: content.roundedAnswer?.places.map { decimalEntryRule($0) },
        checkedText: checkedText, isRight: context.result?.isCorrect, isLocked: context.isLocked
      ) { number in
        context.select(number.map { .activity(.numeric($0)) })
      }
      .id(Self.answerId)
    }
  }
}

extension ActivityStepView {
  /// After Check, the learner's number as the verdict writes it, whoever set it.
  fileprivate var checkedText: String? {
    guard let result = context.result, let value = answer?.number else { return nil }
    let checked = LessonGrading.checkedNumber(value, in: content, isCorrect: result.isCorrect)
    return ActivityNumberFormat.format(checked.value, digits: checked.digits)
  }
}

struct ActivityDataNote: View {
  let data: ActivityData?

  var body: some View {
    if data?.isExample == true {
      DataNote(source: nil)
    } else if let source = data?.source {
      let details = [source.publisher, source.year.map(String.init)].compactMap(\.self)
      DataNote(
        source: details.isEmpty
          ? source.title : "\(source.title) (\(details.joined(separator: ", ")))",
        url: source.url.flatMap(URL.init(string:)))
    }
  }
}

/// The field keeps what the learner typed ("0," on the way to "0,17") and answers with the number it
/// reads.
private struct NumericAnswerField: View {
  @ActivityState("typedNumber") private var typed: String? = nil

  let question: String
  let value: Double?
  let expected: Double
  let tolerance: ActivityCheck.Tolerance
  let unit: String?
  let rule: LocalizedStringResource?
  let checkedText: String?
  /// Checked, the field is marked right or wrong, as main's is.
  let isRight: Bool?
  let isLocked: Bool
  let onChange: (Double?) -> Void

  var body: some View {
    NumericAnswerBox(
      text: Binding(get: { checkedText ?? typed ?? shown }, set: type), unit: unit,
      unitLeads: unit.map { ActivityNumberFormat.unitLeads($0) } ?? false, rule: rule,
      isRight: isRight, isLocked: isLocked,
      label: Text(verbatim: LessonRichText.spoken(question))
    )
    .onChange(of: value) {
      // An answer set elsewhere (going back to the screen) shows as itself.
      if let typed, parseLocalizedNumber(typed, locale: .appLanguage) != value {
        self.typed = nil
      }
    }
  }

  /// A number the canvas set, at the answer's precision rather than its raw reading.
  private var shown: String {
    value.map {
      ActivityNumberFormat.format(
        $0, digits: exactFractionDigitsFor(expected: expected, tolerance: tolerance, value: $0),
        grouping: false)
    } ?? ""
  }

  private func type(_ text: String) {
    typed = text
    onChange(parseLocalizedNumber(text, locale: .appLanguage))
  }
}
