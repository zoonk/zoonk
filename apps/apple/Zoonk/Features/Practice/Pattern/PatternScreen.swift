import SwiftUI

/// Counted once at the end. Mistakes that were only typos get a kind note and nothing to practice.
/// Opened from its row on Today, it opens over the session and ends by going on into the day.
struct PatternScreen: View {
  let patternId: String
  var inDay = false
  var sessionId: String?
  var blockId: String?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.dismiss) private var dismiss
  @Environment(\.practiceHooks) private var hooks
  @State private var load: PracticeLoad<Components.Schemas.MistakePattern> = .loading
  @State private var step: Step = .intro
  @State private var picks: [String] = []
  @State private var draft: PracticeAnswer?
  @State private var checked: Int?
  @State private var isSaving = false
  @State private var saveFailures = 0
  @State private var showsSaveReport = false
  @State private var showsRule = false
  @State private var isExplaining = false
  /// One id for this drill, sent again by Try again, so a retry after a lost response counts once.
  @State private var requestId = UUID().uuidString.lowercased()

  private enum Step: Equatable {
    case intro
    case question(Int)
    case result(Components.Schemas.MistakePatternPracticeResult)
  }

  var body: some View {
    NavigationStack {
      Group {
        switch load {
        case .loading:
          ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        case .failed(let error):
          PracticeLoadFailureView(error: error) { Task { await read() } }
        case .loaded(let pattern):
          content(pattern)
        }
      }
      .studySkipOptions(
        inDay && finished == nil && !isSaving
          ? blockId.map { .task(.block($0), sessionID: sessionId) } : nil
      )
      .navigationBarTitleDisplayMode(.inline)
      .taskClose {
        PracticeCloseButton { close() }
      }
    }
    .completionMoments(
      certificates: finished?.certificates ?? [], ceremony: finished?.ceremony?.value1
    )
    .task(id: session.authenticatedSession) { await read() }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "mistake-pattern", reportType: .saveFailure), isReport: true)
  }

  private var finished: Components.Schemas.MistakePatternPracticeResult? {
    if case .result(let result) = step { result } else { nil }
  }

  @ViewBuilder
  private func content(_ pattern: Components.Schemas.MistakePattern) -> some View {
    if pattern.kind == .typos || pattern.drill.isEmpty {
      PracticeTaskLayout {
        VStack(alignment: .leading, spacing: 8) {
          Text(
            "Mistake pattern", tableName: "Practice",
            comment: "Eyebrow over a noticed mistake pattern."
          )
          .typeStyle(.note.weight(.medium)).foregroundStyle(.mutedForeground)
          Text(
            "Just typos", tableName: "Practice",
            comment: "Title when recent mistakes were only typos."
          )
          .typeStyle(.heroTitle)
          Text(
            "Your recent mistakes were typos, not a rule you're missing. There's nothing to practice.",
            tableName: "Practice"
          )
          .foregroundStyle(.mutedForeground)
        }
      } actions: {
        doneButton
      }
      .navigationTitle(
        Text(
          "Mistake pattern", tableName: "Practice", comment: "Title of a mistake pattern screen.")
      )
      // Read once, it steps aside: a typos note never needs to come back.
      .task { await dismissTypos() }
    } else {
      switch step {
      case .intro:
        PracticeTaskLayout {
          PatternIntroView(pattern: pattern)
        } actions: {
          PracticeMainButton(
            title: LocalizedStringResource(
              "Practice", table: "Practice", comment: "Starts a mistake pattern's drill.")
          ) {
            step = .question(0)
          }
        }
        .navigationTitle(
          Text(
            "Mistake pattern", tableName: "Practice", comment: "Title of a mistake pattern screen.")
        )
      case .question(let index):
        drillQuestion(pattern, index: index)
      case .result(let result):
        PracticeTaskLayout(isResult: true) {
          PracticeResultTitle(
            title: LocalizedStringResource(
              "Practice done", table: "Practice", comment: "End of a practice run."),
            detail: result.correct == result.total
              ? LocalizedStringResource(
                "You've got this rule.", table: "Practice",
                comment: "End of a pattern drill, all right.")
              : nil)
          PracticeResultNumbers(
            correct: result.correct, total: result.total, brainPower: result.brainPower,
            day: DayResult(result))
        } actions: {
          doneButton
        }
        .navigationTitle(Text(pattern.title))
      }
    }
  }

  private func drillQuestion(_ pattern: Components.Schemas.MistakePattern, index: Int) -> some View
  {
    let item = pattern.drill[index]
    let question = PracticeQuestion(
      itemId: "pattern-drill-\(index)", format: .multipleChoice, question: item.sentence,
      options: item.options)
    let isLast = index + 1 == pattern.drill.count
    let result: PracticeItemResult? = checked.map { picked in
      PracticeItemResult(
        answer: .choice(picked),
        correctAnswer: item.options.firstIndex(of: item.answer).map(PracticeAnswer.choice),
        isCorrect: item.options[picked].trimmingCharacters(in: .whitespaces)
          == item.answer.trimmingCharacters(in: .whitespaces))
    }

    let asked = PracticeQuestionView(
      question: question, translation: item.translation, labels: .trueFalse, result: result,
      draft: $draft)

    let checkedQuestion = result.map {
      CheckedQuestion(
        answer: $0.answer, question: question, labels: .trueFalse, isCorrect: $0.isCorrect,
        correctAnswer: $0.correctAnswer, explanation: item.feedback)
    }

    let goOn = PracticeMainButton(
      title: isLast
        ? LocalizedStringResource(
          "See result", table: "Practice",
          comment: "Ends a pattern drill to see its result.")
        : LocalizedStringResource(
          "Continue", table: "Practice", comment: "Moves on after a grade."),
      isBusy: isSaving
    ) {
      isExplaining = false
      if isLast {
        Task { await save(pattern) }
      } else {
        checked = nil
        draft = nil
        step = .question(index + 1)
      }
    }

    return PracticeTaskLayout(
      segments: segments(pattern, index: index), index: index,
      band: checkedQuestion.map { checked in
        BarBand(checked, explain: checked.explains() ? { isExplaining = true } : nil) {}
      }
    ) {
      asked.stimulus
    } response: {
      asked.response
    } actions: {
      if saveFailures > 0, !isSaving {
        PracticeSaveError(
          failures: saveFailures, onReport: { showsSaveReport = true },
          retry: { Task { await save(pattern) } })
      }

      if result != nil {
        goOn
      } else {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Check", table: "Practice", comment: "Sends the answer to be graded."),
          isDisabled: draft == nil
        ) {
          guard case .choice(let picked) = draft else { return }
          checked = picked
          picks.append(item.options[picked])
        }
      }
    }
    .environment(\.answerArrives, true)
    .announcesStatus(checkedQuestion?.announcement)
    .sheet(isPresented: $isExplaining) {
      if let checkedQuestion {
        PracticeExplainSheet(close: { isExplaining = false }) {
          PracticeExplainView(checked: checkedQuestion)
        } bar: {
          PracticeActionRow { goOn }
        }
      }
    }
    .navigationTitle(
      Text("Mistake pattern", tableName: "Practice", comment: "Title of a mistake pattern screen.")
    )
    .toolbar {
      ToolbarItem(placement: .primaryAction) {
        Button {
          showsRule = true
        } label: {
          Text(
            "See the rule", tableName: "Practice",
            comment: "Opens a pattern's rule during its drill.")
        }
      }
    }
    .sheet(isPresented: $showsRule) {
      NavigationStack {
        ScrollView {
          PatternRuleView(pattern: pattern).scenePadding()
        }
        .navigationTitle(
          Text("The rule", tableName: "Practice", comment: "Title of a pattern's rule.")
        )
        .navigationBarTitleDisplayMode(.inline)
        .sheetClose { showsRule = false }
      }
      .presentationDetents([.medium, .large])
      .zoonkSheet()
    }
  }

  private func segments(_ pattern: Components.Schemas.MistakePattern, index: Int)
    -> [TaskSegment]
  {
    pattern.drill.indices.map { position in
      guard position < picks.count else { return position == index ? .current : .ahead }
      return picks[position].trimmingCharacters(in: .whitespaces)
        == pattern.drill[position].answer.trimmingCharacters(in: .whitespaces) ? .right : .wrong
    }
  }

  /// In the day, the session beneath shows the day's next stop.
  private var doneButton: some View {
    PracticeMainButton(
      title: inDay
        ? LocalizedStringResource(
          "Continue", table: "Practice", comment: "Moves on after a grade.")
        : LocalizedStringResource("Done", table: "Practice", comment: "Leaves a finished screen.")
    ) {
      dismiss()
    }
  }

  /// Leaving a day's step goes back to Today, not on into the day.
  private func close() {
    if inDay {
      hooks.navigate(.today)
    } else {
      dismiss()
    }
  }

  private func read() async {
    guard let identity = session.authenticatedSession else { return }

    do {
      let pattern = try await practice.api.pattern(
        token: identity.bearerToken, patternId: patternId)
      guard session.authenticatedSession == identity else { return }
      load = .loaded(pattern)
    } catch let error as APIError {
      if error == .unauthorized { await session.expire(identity) }
      load = .failed(error)
    } catch {
      load = .failed(.unavailable)
    }
  }

  private func dismissTypos() async {
    _ = await practice.write(.patternDone) { identity in
      try await practice.api.dismissPattern(token: identity.bearerToken, patternId: patternId)
    }
  }

  private func save(_ pattern: Components.Schemas.MistakePattern) async {
    isSaving = true
    defer { isSaving = false }

    let answers = picks
    let requestId = requestId

    switch await practice.write(
      .patternDone,
      { identity in
        try await practice.api.practicePattern(
          token: identity.bearerToken, patternId: patternId, answers: answers, requestId: requestId)
      })
    {
    case .done(let result):
      saveFailures = 0
      step = .result(result)
    case .refused, .failed: saveFailures += 1
    case .obsolete: break
    }
  }

}

/// Main's `PatternIntro`: the pattern's name with how often it came up, where the learner slipped
/// with the changed words marked, the rule and its contrast.
private struct PatternIntroView: View {
  let pattern: Components.Schemas.MistakePattern

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      HStack(alignment: .top, spacing: 16) {
        Text(pattern.title)
          .typeStyle(.heroTitle)
          .frame(maxWidth: .infinity, alignment: .leading)
          .accessibilityAddTraits(.isHeader)

        if pattern.occurrences > 1 {
          Text(
            "\(pattern.occurrences)×", tableName: "Practice",
            comment:
              "A small badge beside a mistake pattern's title: how many times it came up, such as “2×”."
          )
          .typeStyle(.data.weight(.medium))
          .foregroundStyle(.destructiveText)
          .padding(.horizontal, 8)
          .padding(.vertical, 4)
          .background(Color.destructive.opacity(0.12), in: .rect(cornerRadius: 6))
          .padding(.top, 8)
          .accessibilityLabel(
            Text(
              "It came up \(pattern.occurrences) times in your recent answers.",
              tableName: "Practice", comment: "How often a mistake pattern came up."))
        }
      }

      PatternCases(examples: pattern.examples)

      LessonTextBlocks(pattern.rule)

      PatternContrast(contrast: pattern.contrast)
    }
  }
}

/// The rule beside the drill: its contrast, the rule, then where the learner slipped.
private struct PatternRuleView: View {
  let pattern: Components.Schemas.MistakePattern

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      PatternContrast(contrast: pattern.contrast)
      LessonTextBlocks(pattern.rule)
      PatternCases(examples: pattern.examples)
    }
  }
}

/// Where the learner slipped, with the changed words marked: the first case with its fix, the
/// others as said.
private struct PatternCases: View {
  let examples: [Components.Schemas.MistakePattern.ExamplesPayloadPayload]

  var body: some View {
    if let first = examples.first {
      let parts = ChangedWords.of(answer: first.answer, correct: first.correctAnswer)

      VStack(alignment: .leading, spacing: 16) {
        VStack(alignment: .leading, spacing: 8) {
          PatternCaseLine(parts: parts.answer, isRight: false)
          PatternCaseLine(parts: parts.correct, isRight: true)
        }

        ForEach(Array(examples.dropFirst().enumerated()), id: \.offset) { _, example in
          Divider()
          PatternCaseLine(
            parts: ChangedWords.of(answer: example.answer, correct: example.correctAnswer).answer,
            isRight: false)
        }
      }
      .typeStyle(.lead)
    }
  }
}

private struct PatternCaseLine: View {
  let parts: ChangedWords
  let isRight: Bool

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: isRight ? "checkmark" : "xmark")
        .typeStyle(.note.weight(.semibold))
        .foregroundStyle(isRight ? Color.success : .destructive)
        .accessibilityHidden(true)

      Text(sentence)
        .foregroundStyle(Color(.foreground))
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      isRight
        ? Text(
          "Correct version", tableName: "Practice",
          comment: "Label of the corrected sentence in a pattern.")
        : Text(
          "You said", tableName: "Practice", comment: "Label of the learner's slip in a pattern.")
    )
    .accessibilityValue(Text(parts.before + parts.changed + parts.after))
  }

  /// The changed run keeps its spacing outside the mark, so the mark hugs the words.
  private var sentence: AttributedString {
    let words = String(parts.changed.reversed().drop { $0.isWhitespace }.reversed())
    var marked = AttributedString(words)
    marked.backgroundColor = (isRight ? Color.success : .destructive).opacity(0.12)
    marked.foregroundColor = isRight ? .successText : .destructiveText

    if !isRight {
      marked.strikethroughStyle = .single
    }

    return AttributedString(parts.before) + marked
      + AttributedString(String(parts.changed.dropFirst(words.count)))
      + AttributedString(parts.after)
  }
}

/// Main's `ContrastRows`: each form with what it goes with, and an example at the row's end.
private struct PatternContrast: View {
  let contrast: [Components.Schemas.MistakePattern.ContrastPayloadPayload]

  var body: some View {
    if !contrast.isEmpty {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(contrast.enumerated()), id: \.offset) { index, row in
          if index > 0 { Divider() }

          HStack(alignment: .firstTextBaseline, spacing: 12) {
            label(row.label)
              .frame(maxWidth: .infinity, alignment: .leading)

            Text(row.example)
              .foregroundStyle(.mutedForeground)
              .multilineTextAlignment(.trailing)
          }
          .typeStyle(.note)
          .padding(.vertical, 10)
        }
      }
    }
  }

  /// "since + quando começou": the form in ink, what it goes with quiet.
  private func label(_ label: String) -> Text {
    let parts = label.components(separatedBy: " + ")
    let head = Text(parts.first ?? label).fontWeight(.semibold).foregroundStyle(Color(.foreground))

    guard parts.count > 1 else {
      return head
    }

    return Text(
      "\(head)\(Text(verbatim: " + " + parts.dropFirst().joined(separator: " + ")).foregroundStyle(.mutedForeground))"
    )
  }
}
