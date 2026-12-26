import SwiftUI

extension View {
  func activityCheckQuestion() -> some View {
    typeStyle(.snugReading.weight(.semibold))
  }
}

extension ActivityStepContent {
  /// The question is about what the canvas shows, so the two sit side by side on a spread. An
  /// interaction's canvas is the answer, and so is one that takes the number itself.
  var asksAboutCanvas: Bool {
    if practice != nil || renderer?.answersOnCanvas == true { return false }
    if case .interaction = check { return false }
    return true
  }
}

struct ActivityStepView: View {
  static let answerId = "activity-answer"

  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.isPaneSplit) private var isPaneSplit
  @State private var acceptsTap = false

  @Environment(ActivityWork.self) private var work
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
  /// holds the question and its answer.
  private var isCanvasOnScreen: Bool { isPaneSplit && content.asksAboutCanvas }

  var body: some View {
    if let practice = content.practice, context.practiceView == .bridge {
      if part == .screen {
        VStack(alignment: .leading, spacing: 8) {
          Chip(Text("In practice", tableName: "Player", comment: "Introduction to a hands-on task"))
          LessonQuestionText(text: practice.bridge.title)
        }
        LessonRichText(practice.bridge.text).typeStyle(.body)
        source
      } else if content.template != "labeledDiagram" {
        canvas.disabled(true).allowsHitTesting(false)
      }
    } else {
      task
    }
  }

  // A lesson opens a new page for the debrief. A replay keeps its question in place and puts
  // corrections in Explain, except for an ungraded solution, which has no verdict bar.
  private var showsDebrief: Bool {
    context.practiceView == .debrief || context.result?.checked == false
  }

  private var title: String {
    if content.practice != nil, showsDebrief {
      if answer?.kind == "revealed" {
        return String(
          localized: "Solution", table: "ActivitiesCode", comment: "Worked solution to a practice")
      }
      if content.check.isExplore, let result = context.result,
        let title = content.renderer?.resultTitle(content, result)
      {
        return title
      }
    }
    if case .numeric(let question, _, _, _, _, _, _) = content.check,
      content.renderer?.numericQuestionAsTitle(content) == true
    {
      return question
    }
    return content.prompt
  }

  @ViewBuilder private var task: some View {
    switch part {
    case .screen:
      if content.practice == nil,
        let badge = activityRenderers.renderer(for: content.template)?.badge?.badge(for: content),
        badge.isShown(over: content.prompt)
      {
        Chip(Text(badge.title), systemImage: badge.systemImage)
      }

      if content.practice != nil, showsDebrief {
        QuestionTitle(text: title, isMuted: false)
      } else {
        LessonQuestionText(text: title)
      }
      if let practice = content.practice, context.practiceView == nil, !showsDebrief {
        LessonRichText(practice.bridge.text).typeStyle(.body).foregroundStyle(.mutedForeground)
      }
      source

      if isCanvasOnScreen {
        canvas
      }
    case .turn:
      turn
      if content.practice != nil, showsDebrief, let result = context.result {
        if let explanation, result.practiceFeedback == nil,
          !result.checked || explanation != result.feedback
        {
          LessonRichText(explanation).typeStyle(.lessonText)
        }
      }
    }
  }

  @ViewBuilder private var source: some View {
    LessonPictureView(
      image: step.image, alt: step.picture?.alt, isPending: step.imagePending, asks: true)
    if content.template == "categorize",
      let excerpt = try? content.fields(as: CategorizeFields.self).excerpt
    {
      let table = RichTextBlock.parse(excerpt).contains {
        if case .table = $0 { return true }
        return false
      }
      LessonTextBlocks(excerpt)
        .typeStyle(.body)
        .padding(.leading, table ? 0 : 12)
        .overlay(alignment: .leading) {
          if !table { Rectangle().fill(Color.vizAccent).frame(width: 3) }
        }
    }
  }

  private var explanation: String? {
    if case .choice(_, let options, _, _) = content.check {
      return options.first(where: \.isCorrect)?.reason
    }
    return content.check.explanation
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
  }

  private var locksPractice: Bool { content.practice != nil && context.isLocked }

  @ViewBuilder
  private var canvas: some View {
    let canvasContext = ActivityCanvasContext(
      optionPictures: step.optionPictures, imagePending: step.imagePending,
      preview: context.practiceView == .bridge, showsDebrief: showsDebrief,
      result: context.result, template: content.template,
      payload: content.payload, check: content.check,
      phase: context.result.map { .checked(isCorrect: $0.isCorrect) } ?? .answering,
      answer: context.practiceView == .bridge ? nil : answer,
      setAnswer: { value in
        if !context.isLocked, context.practiceView != .bridge {
          context.select(value.map(LessonAnswer.activity))
        }
      },
      complete: { value in
        if !context.isLocked, context.practiceView != .bridge {
          context.complete(.activity(value))
        }
      }, data: content.data, baseMap: content.baseMap, roundedAnswer: content.roundedAnswer,
      minTolerance: content.minTolerance, codeLanguage: content.codeLanguage,
      score: content.score)

    // As on main, nothing on the canvas answers (taps, menus, number keys) until a required
    // picture is drawn.
    Group {
      if let renderer = activityRenderers.renderer(for: content.template) {
        renderer.canvas(canvasContext)
      }
    }
    // A practice's result is read, not used: it takes no touches, and each renderer draws its
    // values instead of its controls once checked.
    .disabled(context.waitsForPicture || (locksPractice && context.result == nil))
    .allowsHitTesting(!locksPractice)
    .environment(
      canvasContext.preview || (answer?.kind == "revealed" && content.practice != nil)
        ? ActivityWork() : work)
  }

  private var canvasQuestion: CanvasQuestion {
    guard context.result == nil else { return .ready }
    let stage = activityRenderers.renderer(for: content.template)?.question(content, work) ?? .ready
    return stage == .filling && answer != nil ? .ready : stage
  }

  @ViewBuilder
  private var checkArea: some View {
    if canvasQuestion != .filling {
      question
        .allowsHitTesting(canvasQuestion != .filled || acceptsTap)
        .task(id: canvasQuestion) {
          guard canvasQuestion == .filled else {
            acceptsTap = false
            return
          }
          try? await Task.sleep(for: SecondTap.window)
          if !Task.isCancelled { acceptsTap = true }
        }
    }
  }

  @ViewBuilder
  private var question: some View {
    switch content.check {
    case .choice(let question, let options, _, _):
      LessonRichText(question)
        .activityCheckQuestion()
      LessonOptionList(
        options: options.map { LessonOption(id: $0.id, text: $0.text, isCorrect: $0.isCorrect) },
        selectedId: answer?.optionId,
        isChecked: context.result != nil,
        isLocked: context.isLocked, takesNumberKeys: canvasQuestion != .editing
      ) { context.select(.activity(.choice(optionId: $0))) }
      .padding(.bottom, 16)
      .id(Self.answerId)
    case .numeric:
      if !content.usesControls
        && activityRenderers.renderer(for: content.template)?.answersOnCanvas != true
      {
        numericQuestion
      }
    case .interaction, .explore:
      EmptyView()
    }
  }

  @ViewBuilder
  private var numericQuestion: some View {
    if case .numeric(let question, let expected, let tolerance, let unit, _, _, _) = content.check {
      LessonRichText(question)
        .activityCheckQuestion()
      NumericAnswerField(
        question: question, value: answer?.number, expected: expected, tolerance: tolerance,
        unit: unit, rule: content.roundedAnswer?.places.map { decimalEntryRule($0) },
        checkedText: answer?.kind == "revealed"
          ? ActivityNumberFormat.format(expected, unit: nil) : checkedText,
        isRight: answer?.kind == "revealed" ? nil : context.result?.isCorrect,
        isLocked: context.isLocked
      ) { number in
        context.select(
          number.map { .activity(content.renderer?.numeric($0, work) ?? .numeric($0)) })
      }
      .padding(.bottom, 16)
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
struct NumericAnswerField: View {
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
      label: Text(verbatim: LessonRichText.spoken(question)),
      placeholder: Text("Your answer", tableName: "Practice")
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
