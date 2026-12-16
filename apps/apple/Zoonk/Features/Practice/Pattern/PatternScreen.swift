import SwiftUI

/// Counted once at the end. Mistakes that were only typos get a kind note and nothing to practice.
/// Opened from its row on Today, it opens over the session and ends by going on into the day.
struct PatternScreen: View {
  let patternId: String

  private struct Submission: Codable {
    let answers: [String]
    let requestId: String
  }

  private var submissionKey: String { "pattern.unsent.\(patternId)" }

  private var submission: Submission? {
    UserDefaults.standard.data(forKey: submissionKey).flatMap {
      try? JSONDecoder().decode(Submission.self, from: $0)
    }
  }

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
          PageLoading()
        case .failed(let error):
          PracticeLoadFailureView(error: error) { Task { await read() } }
        case .loaded(let pattern):
          content(pattern)
        }
      }
      .navigationBarTitleDisplayMode(.inline)
      .taskClose {
        PracticeCloseButton { dismiss() }
      }
    }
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
            "Mistake pattern", tableName: "Practice"
          )
          .typeStyle(.note.weight(.medium)).foregroundStyle(.mutedForeground)
          Text(
            "Just typos", tableName: "Practice"
          )
          .typeStyle(.heroTitle)
          Text(
            "Your recent mistakes were typos, not a rule you’re missing. There’s nothing to practice.",
            tableName: "Practice"
          )
          .foregroundStyle(.mutedForeground)
        }
      } actions: {
        doneButton
      }
      .navigationTitle(
        Text(
          "Mistake pattern", tableName: "Practice")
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
              "Practice", table: "Practice", comment: "[action] Starts a mistake pattern's drill.")
          ) {
            step = .question(0)
          }
        }
        .navigationTitle(
          Text(
            "Mistake pattern", tableName: "Practice")
        )
      case .question(let index):
        drillQuestion(pattern, index: index)
      case .result(let result):
        ResultStory(earned: StoryBeat.earned(from: DayResult(result), id: "pattern:\(pattern.id)"))
        {
          page in
          PracticeTaskLayout(isResult: true) {
            PracticeResultTitle(
              title: LocalizedStringResource(
                "Practice done", table: "Practice"),
              detail: result.correct == result.total
                ? LocalizedStringResource(
                  "You’ve got this rule.", table: "Practice")
                : nil)
            PracticeResultNumbers(
              correct: result.correct, total: result.total, brainPower: result.brainPower)
          } actions: {
            if let next = page.next {
              ResultContinueButton(action: next)
            } else {
              doneButton
            }
          }
          .taskProgressBar(page.dots)
        } wayOn: {
          doneButton
        }
        .taskTitle(Text(pattern.title))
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
      title: result == nil
        ? LocalizedStringResource("Check", table: "Practice")
        : isLast
          ? LocalizedStringResource(
            "See result", table: "Practice")
          : LocalizedStringResource(
            "Continue", table: "Practice"),
      isBusy: isSaving, isDisabled: result == nil && draft == nil
    ) {
      if result == nil {
        guard case .choice(let picked) = draft else { return }
        checked = picked
        picks.append(item.options[picked])
      } else if isLast {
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
        BarBand(checked, explain: nil, wholeReason: true) {}
      }
    ) {
      PatternStimulus(question: asked, pattern: pattern) { showsRule = true }
    } response: {
      asked.response
    } actions: {
      if saveFailures > 0, !isSaving {
        PracticeSaveError(
          failures: saveFailures, onReport: { showsSaveReport = true },
          retry: { Task { await save(pattern) } })
      }

      goOn.practiceFocus(result == nil ? .check : .next)
    }
    .practiceFlow(
      saveFailures > 0 && !isSaving ? .retry : result == nil ? .answer : .next,
      question: question
    )
    .environment(\.answerArrives, true)
    .announcesStatus(checkedQuestion?.announcement)
    .answerSounds(answer: draft, verdict: checkedQuestion?.verdict.sound)
    .taskTitle(Text(pattern.title))
    .sheet(isPresented: $showsRule) {
      NavigationStack {
        ScrollView {
          PatternRuleView(pattern: pattern).scenePadding()
        }
        .navigationTitle(Text(pattern.title))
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

  private var doneButton: some View {
    PracticeMainButton(
      title: LocalizedStringResource(
        "Done", table: "Practice", comment: "[button] Leaves a finished screen.")
    ) {
      dismiss()
    }
  }

  private func read() async {
    guard let identity = session.authenticatedSession else { return }

    do {
      let pattern = try await practice.api.pattern(
        token: identity.bearerToken, patternId: patternId)
      guard session.authenticatedSession == identity else { return }
      if let pending = submission, pending.answers.count == pattern.drill.count,
        let last = pending.answers.last,
        let picked = pattern.drill.last?.options.firstIndex(of: last),
        zip(pending.answers, pattern.drill).allSatisfy({ $1.options.contains($0) })
      {
        requestId = pending.requestId
        picks = pending.answers
        checked = picked
        draft = .choice(picked)
        saveFailures = 1
        step = .question(pattern.drill.count - 1)
      }
      load = .loaded(pattern)
    } catch let error as APIError {
      if error == .unauthorized { await session.expire(identity) }
      load = .failed(error)
    } catch {
      load = .failed(.unavailable)
    }
  }

  private func dismissTypos() async {
    _ = await practice.write(.patternDone, onPurpose: true) { identity in
      try await practice.api.dismissPattern(token: identity.bearerToken, patternId: patternId)
    }
  }

  private func save(_ pattern: Components.Schemas.MistakePattern) async {
    isSaving = true
    defer { isSaving = false }

    let answers = picks
    let requestId = requestId
    if let data = try? JSONEncoder().encode(Submission(answers: answers, requestId: requestId)) {
      UserDefaults.standard.set(data, forKey: submissionKey)
    }

    switch await practice.write(
      .patternDone,
      { identity in
        try await practice.api.practicePattern(
          token: identity.bearerToken, patternId: patternId, answers: answers, requestId: requestId)
      })
    {
    case .done(let result):
      if submission?.requestId == requestId {
        UserDefaults.standard.removeObject(forKey: submissionKey)
      }
      saveFailures = 0
      step = .result(result)
    case .refused, .failed: saveFailures += 1
    case .obsolete: break
    }
  }

}

/// Main's `PatternIntro`: the pattern's name with how often it came up, where the learner slipped
/// with the changed words marked, the rule and its contrast.
struct PatternIntroView: View {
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

private struct PatternStimulus: View {
  @Environment(\.isPaneSplit) private var isSplit

  let question: PracticeQuestionView
  let pattern: Components.Schemas.MistakePattern
  let showRule: () -> Void

  var body: some View {
    question.stimulus
      .taskOptions(isShown: !isSplit, label: Text("More options", tableName: "Today")) {
        Button(action: showRule) {
          Label {
            Text("See the rule", tableName: "Practice")
          } icon: {
            Image(systemName: "book")
          }
        }
      }

    if isSplit {
      Divider()
      SectionLabel(Text("The rule", tableName: "Practice"))
      PatternRuleView(pattern: pattern)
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

private struct PatternCases: View {
  let examples: [Components.Schemas.MistakePattern.ExamplesPayloadPayload]

  var body: some View {
    if !examples.isEmpty {
      VStack(alignment: .leading, spacing: 16) {
        ForEach(Array(examples.enumerated()), id: \.offset) { index, example in
          if index > 0 { RowDivider() }

          let parts = ChangedWords.of(answer: example.answer, correct: example.correctAnswer)
          VStack(alignment: .leading, spacing: 8) {
            CorrectionLine(parts: parts.answer, isRight: false, label: youSaid)
            CorrectionLine(parts: parts.correct, isRight: true, label: correctVersion)
          }
        }
      }
    }
  }

  private var youSaid: Text {
    Text(
      "You said", tableName: "Practice",
      comment: "[correction-label] Label of the learner's slip in a pattern.")
  }

  private var correctVersion: Text {
    Text(
      "Correct version", tableName: "Practice",
      comment:
        "[spoken-lead-in] A screen reader introduction to the fixed sentence under the wrong one."
    )
  }
}

private struct PatternContrast: View {
  let contrast: [Components.Schemas.MistakePattern.ContrastPayloadPayload]

  var body: some View {
    if !contrast.isEmpty {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(contrast.enumerated()), id: \.offset) { index, row in
          if index > 0 { RowDivider() }

          let form = label(row.label)
          let example = Text(row.example).foregroundStyle(.mutedForeground)
          ViewThatFits(in: .horizontal) {
            HStack(alignment: .firstTextBaseline, spacing: 0) {
              form
              Spacer(minLength: 12)
              example
            }
            VStack(alignment: .leading, spacing: 4) {
              form
              example
            }
            .frame(maxWidth: .infinity, alignment: .leading)
          }
          .accessibilityElement(children: .combine)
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
