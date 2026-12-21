import SwiftUI

/// Like the exam room: one question at a time with no feedback.
struct MockRunnerView: View {
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.windowWidth) private var windowWidth
  @Environment(\.windowHeight) private var windowHeight
  /// Kept through folding and unfolding iPhone Duo, and never turned into a sheet over the question
  /// when the screen narrows.
  @State private var showsAnswerSheet = false
  @State private var answerSheetInSheet = false
  @State private var fitsTwoPages = false
  @State private var confirmsHandIn = false
  @State private var pace: MockPaceReading?
  @Bindable var run: MockRun
  let view: MockView
  let current: MockCurrent

  var body: some View {
    Group {
      if let question = run.question {
        pages(question)
          // Outside the pages, which folding or unfolding draws again: the question's time and its
          // own clock count once per question.
          .id(question.id)
          .onAppear { run.show(question.itemId) }
          .itemClock(run: run, question: question)
      }
    }
    .onGeometryChange(for: Bool.self) {
      [isStacked, windowWidth, windowHeight] proxy in
      PaneSpace(proxy).panes(
        primaryShare: 0.5, stacked: isStacked,
        window: CGSize(width: windowWidth, height: windowHeight)) != nil
    } action: {
      fitsTwoPages = $0
    }
    .navigationTitle(MockLabels.title(number: view.number))
    .toolbar {
      ToolbarItem(placement: .principal) { MockClock(deadline: current.deadline, pace: pace) }
      ToolbarItem(placement: .primaryAction) {
        Button {
          // One left open beside the question before iPhone Duo closed is hidden, so this opens it.
          if showsAnswerSheet, fitsTwoPages {
            showsAnswerSheet = false
          } else {
            showsAnswerSheet = true
            answerSheetInSheet = !fitsTwoPages
          }
        } label: {
          Text(
            "Sheet", tableName: "Mock",
            comment:
              "Short label of a small button that opens the mock exam's answer sheet. Screen readers and voice control call the button \"Answer sheet\", so the label must be a word copied letter for letter from your translation of \"Answer sheet\", such as its first word."
          )
        }
        .accessibilityLabel(Text("Answer sheet", tableName: "Mock"))
      }
    }
    .questionOptions(
      run.question.flatMap {
        $0.format == .essay ? .written(itemId: $0.itemId, screen: .mockQuestion) : nil
      }
    )
    .deadline(current.deadline, run: run)
    .task(id: current.section) {
      while !Task.isCancelled {
        pace = run.pace(at: .now, previous: pace)
        try? await Task.sleep(for: .seconds(1))
      }
    }
    .sheet(
      isPresented: Binding(
        get: { showsAnswerSheet && answerSheetInSheet },
        set: { isShown in
          // SwiftUI also calls this when the sheet leaves for the pane, which keeps it open.
          if !isShown, answerSheetInSheet { showsAnswerSheet = false }
        })
    ) {
      answerSheet(isBeside: false).presentationDetents([.medium, .fraction(0.8)])
        .zoonkSheet()
    }
    .onChange(of: fitsTwoPages) { _, fits in
      if fits { answerSheetInSheet = false }
    }
    .alert(handInTitle, isPresented: $confirmsHandIn) {
      Button(role: .cancel) {
      } label: {
        Text("Keep answering", tableName: "Mock", comment: "Cancels handing in")
      }
      Button(role: .destructive) {
        Task { await run.submitSection() }
      } label: {
        Text("Hand in", tableName: "Mock", comment: "Confirms handing in")
      }
    } message: {
      Text(
        verbatim: [
          MockSectionCounts(run: run).leftOpen,
          String(
            localized: "After this, your answers can’t change.", table: "Mock",
            comment: "Handing in is final"),
        ].joinedSentences()
      )
    }
  }

  /// Side panels are panes, never inspectors: one presented while iPhone Duo is folded misplaces
  /// the screen beside it.
  @ViewBuilder
  private func pages(_ question: MockQuestion) -> some View {
    if showsAnswerSheet, fitsTwoPages {
      PaneSplit(primaryShare: 0.5, isSpread: true) {
        QuestionColumn(readableWidth: 720, spacing: 16, note: run.barNote) {
          progress
        } content: {
          questionParts(question)
        } actions: {
          actionBar
        }
        .environment(\.isPaneSplit, false)
      } secondary: {
        answerSheet(isBeside: true)
      } single: {
        spread(question)
      }
    } else {
      spread(question)
    }
  }

  private func spread(_ question: MockQuestion) -> some View {
    QuestionSpread(
      readableWidth: 720, spacing: 16, hasPassage: question.practice?.hasPassage == true,
      note: run.barNote
    ) {
      progress
    } stimulus: {
      MockQuestionMeta(run: run, question: question)
      MockQuestionCard(run: run, view: view, question: question, part: .stimulus)
    } response: {
      MockQuestionCard(run: run, view: view, question: question, part: .response)
      MovesNote(moves: run.moves)
    } actions: {
      actionBar
    }
  }

  @ViewBuilder
  private func questionParts(_ question: MockQuestion) -> some View {
    MockQuestionMeta(run: run, question: question)
    MockQuestionCard(run: run, view: view, question: question, part: .stimulus)
    MockQuestionCard(run: run, view: view, question: question, part: .response)
    MovesNote(moves: run.moves)
  }

  /// Main's `TaskHeaderProgress` under the bar: the share of this section answered, and a written
  /// answer's count, in view however long the answer grows.
  private var progress: some View {
    VStack(spacing: 6) {
      sectionMeter

      if let question = run.question, let count = MockEssayCount.of(question, run: run) {
        WritingLineCount(count: count, meter: false)
          .accessibilityHidden(true)
      }
    }
    .frame(maxWidth: 720)
    .scenePadding(.horizontal)
    .padding(.bottom, 4)
    .frame(maxWidth: .infinity)
  }

  private var sectionMeter: some View {
    let counts = MockSectionCounts(run: run)

    return Meter(
      value: Double(counts.answered),
      total: Double(max(counts.total, 1)), height: 4
    )
    .overlay {
      if let pace {
        MeterTick(share: pace.mark, color: pace.speedUp ? .warning : Color(.foreground))
      }
    }
    .accessibilityLabel(
      Text(
        "Questions answered in this section", tableName: "Mock",
        comment: "VoiceOver label of the bar under a mock's clock")
    )
  }

  private var actionBar: some View {
    MockActionBar {
      UnsureButton(run: run)
      nextButton
    }
    // Main's arrows: the next and the previous question, where the section lets the learner go.
    .shortcut(.next, isEnabled: !isLastQuestion && canGo(to: run.position + 1)) {
      run.go(to: run.position + 1)
    }
    .shortcut(.previous, isEnabled: canGo(to: run.position - 1)) {
      run.go(to: run.position - 1)
    }
  }

  private func canGo(to position: Int) -> Bool {
    !run.pending && !run.timeUp && run.moves.canOpen(position)
  }

  private func answerSheet(isBeside: Bool) -> some View {
    MockAnswerSheet(run: run, view: view, isBeside: isBeside) {
      showsAnswerSheet = false
      confirmsHandIn = true
    } onPick: { position in
      run.go(to: position)
      // Over the question it opens, the sheet closes; beside it, it stays.
      if !isBeside { showsAnswerSheet = false }
    }
  }

  private var isLastQuestion: Bool {
    run.position >= run.questions.count - 1
  }

  private var nextButton: some View {
    BusyButton(isBusy: run.busy == .submit) {
      if isLastQuestion {
        confirmsHandIn = true
      } else {
        run.go(to: run.position + 1)
      }
    } label: {
      if !isLastQuestion {
        TaskActionLabel(
          title: LocalizedStringResource(
            "Next", table: "Mock", comment: "[navigation-action] The next question"))
      } else if view.isLastSectionCurrent {
        Text("Hand in", tableName: "Mock", comment: "Hands in the last section")
      } else {
        Text("Hand in section", tableName: "Mock", comment: "Hands in a section")
      }
    }
    .buttonStyle(.mainAction)
    .controlSize(.large)
    .disabled(run.busy != .submit && (run.pending || !run.moves.canAdvance))
    // In a written answer's field Return is a new line, so it never moves on from one.
    .keyboardShortcut(
      isLastQuestion || run.question?.format == .essay ? nil : .defaultAction)
  }

  private var handInTitle: Text {
    view.isLastSectionCurrent
      ? Text("Hand in the mock exam?", tableName: "Mock", comment: "Confirms handing in a mock")
      : Text("Hand in this section?", tableName: "Mock", comment: "Confirms handing in a section")
  }
}

private struct MockQuestionMeta: View {
  let run: MockRun
  let question: MockQuestion

  var body: some View {
    AccessibilityStack {
      Spacer(minLength: 0)
      if let place = writtenTestPlace {
        // A written test counts its questions.
        Text(
          "\(String(place.number)) of \(String(place.total))", tableName: "Mock",
          comment: "A written test question's place, like '1 of 2'")
      } else if question.format != .essay {
        let place = sectionPlace
        Text("\(place.number) of \(place.total)", tableName: "Mock", comment: "Question place")
          .monospacedDigit()
      }
    }
    .typeStyle(.data)
    .foregroundStyle(.mutedForeground)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(accessibilityPlace)
  }

  private var sectionPlace: (number: Int, total: Int) {
    if let total = run.current?.questionTotal {
      return (question.number, total)
    }
    return (run.position + 1, run.questions.count { $0.format != .essay })
  }

  private var writtenTestPlace: (number: Int, total: Int)? {
    run.writtenTestPlace(of: question)
  }

  private var accessibilityPlace: Text {
    if question.format == .essay {
      return Text(verbatim: MockLabels.writtenPlace(question.writing, area: question.area))
    }

    let place = sectionPlace
    return Text(
      MockLabels.questionPlace(number: place.number, total: place.total, area: question.area))
  }
}

private struct MockQuestionCard: View {
  enum Part {
    case stimulus
    case response
  }

  @Environment(\.isPaneSplit) private var isPaneSplit
  let run: MockRun
  let view: MockView
  let question: MockQuestion
  let part: Part

  var body: some View {
    let isLocked = run.timeUp || run.pending || !run.moves.canChange(run.position)

    if let practice = question.practice {
      let allowsBlank =
        view.scoring == .net && question.format == .trueFalse && !run.moves.mustAnswer
      let asked = PracticeQuestionView(
        question: practice, labels: view.trueFalseLabels,
        allowsBlank: allowsBlank,
        isLocked: isLocked, continuesSet: previous?.set?.id == question.set?.id,
        askedIn: view.blockId, recordingQuestions: recordingQuestions, served: served,
        draft: run.answerBinding(for: question))

      switch part {
      case .stimulus: asked.stimulus
      case .response: asked.response
      }
    } else {
      switch (part, isPaneSplit) {
      case (.stimulus, true):
        MockEssayPrompt(question: question)
      case (.stimulus, false):
        VStack(alignment: .leading, spacing: 12) {
          MockEssayPrompt(question: question)
          MockEssayBox(run: run, view: view, question: question, isLocked: isLocked)
        }
      case (.response, true):
        MockEssayBox(run: run, view: view, question: question, isLocked: isLocked)
      case (.response, false):
        EmptyView()
      }
    }
  }

  /// Handing in empties the run's questions while this card still draws its last one.
  private var previous: MockQuestion? {
    let index = run.position - 1
    return run.questions.indices.contains(index) ? run.questions[index] : nil
  }

  /// The exam plays each recording a set number of times and gives none back, so the mock counts
  /// plays across devices.
  private var served: ServedPlays? {
    guard let set = question.set, set.listening != nil else { return nil }
    let played = run.current?.plays.first { $0.setId == set.id }?.played ?? 0
    return ServedPlays(played: played) { [run] in await run.play(setId: set.id) }
  }

  private var recordingQuestions: (prompts: [String], current: Int)? {
    guard let set = question.set, set.listening != nil else { return nil }
    let onRecording = run.questions.filter { $0.set?.id == set.id }
    return (onRecording.map(\.question), onRecording.firstIndex(of: question) ?? 0)
  }
}

/// A written question reads as it does in practice: its topic, the support text, what to write.
private struct MockEssayPrompt: View {
  let question: MockQuestion

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let set = question.set {
        ItemSetStimulusView(set: set)
      }

      if let writing = question.writing {
        Text(writing.title)
          .typeStyle(.section)
          .accessibilityAddTraits(.isHeader)

        WritingQuestionText(
          question: WritingQuestion(context: question.context, text: question.question))
      } else {
        ItemSupportView(context: question.context, image: nil, visual: nil)
        QuestionTitle(text: question.question)
      }
    }
  }
}

/// A written answer's count in the mock: its lines against the limit, or its words once it has
/// some where the question has no line limit.
enum MockEssayCount {
  @MainActor
  static func of(_ question: MockQuestion, run: MockRun) -> WritingCount? {
    guard question.format == .essay else { return nil }

    var text = ""
    if case .text(let typed) = run.answerBinding(for: question).wrappedValue { text = typed }

    if let writing = question.writing { return WritingLabels.lineCount(text, writing: writing) }

    let count = WritingLabels.lineCount(text, writing: nil)
    return WordCount.count(text) > 0 ? count : nil
  }
}

private struct MockEssayBox: View {
  let run: MockRun
  let view: MockView
  let question: MockQuestion
  let isLocked: Bool
  @State private var isFocused = false

  private var label: Text {
    Text("Your answer", tableName: "Essay", comment: "The box for a written answer")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      label
        .typeStyle(.body.weight(.medium))
        .accessibilityHidden(true)

      let count = MockEssayCount.of(question, run: run)

      // In the list the box grows with the answer.
      FittedTextInput(
        text: text, limit: EssayWriter.maxLength, axis: .vertical, growsWithText: true
      ) { text, selection in
        ScrollingTextField(
          text: text, selection: selection, isFocused: $isFocused, style: .writing, growsFrom: 280
        )
        .disabled(isLocked)
        .accessibilityLabel(label)
        .accessibilityHint(Text(count?.words ?? ""))
      }
      .fieldBorder(isFocused: isFocused, holdsFocus: true)

    }
  }

  private var text: Binding<String> {
    let answer = run.answerBinding(for: question)

    return Binding(
      get: {
        if case .text(let text) = answer.wrappedValue { return text }
        return ""
      },
      set: { answer.wrappedValue = .text($0) })
  }
}

/// Marks the question as one the learner isn't sure of, to check before handing in where it can
/// still change; the result shows how those answers went. The first mark on a device says so once.
private struct UnsureButton: View {
  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.hasHardwareKeyboard) private var hasKeyboard
  @AppStorage("mockUnsureTipShown") private var tipShown = false
  @State private var showsTip = false
  let run: MockRun

  var body: some View {
    let unsure = run.question.map { run.drafts[$0.itemId]?.unsure ?? false } ?? false
    let typesAnswer = run.question.map { [.typed, .numeric, .essay].contains($0.format) } ?? true

    let toggle = {
      run.toggleUnsure()
      if !unsure, !tipShown {
        tipShown = true
        showsTip = true
      }
    }

    Toggle(isOn: Binding(get: { unsure }, set: { _ in toggle() })) {
      Label {
        HStack(spacing: 8) {
          Text(
            "Not sure", tableName: "Mock",
            comment:
              "A toggle button in a mock exam: marks the current answer as one the learner isn't sure of, to check before handing in. Its label stays the same when pressed."
          )
          if hasKeyboard && !typesAnswer {
            KeyMarker(key: "U")
          }
        }
      } icon: {
        Image(systemName: unsure ? "bookmark.fill" : "bookmark")
      }
    }
    .toggleStyle(.button)
    .labelStyle(
      typeSize.isAccessibilitySize ? AnyLabelStyle(.iconOnly) : AnyLabelStyle(.titleAndIcon)
    )
    .buttonStyle(.outline)
    .controlSize(.large)
    .buttonTone(unsure ? .warning : .neutral)
    .disabled(run.timeUp || run.pending)
    .shortcut(.unsure, isEnabled: !typesAnswer && !run.timeUp && !run.pending, perform: toggle)
    .popover(isPresented: $showsTip, attachmentAnchor: .point(.top), arrowEdge: .bottom) {
      Group {
        if run.moves.canRecheck {
          Text(
            "Check it again before you hand in. Your result shows how these answers went.",
            tableName: "Mock")
        } else {
          Text("Your result shows how these answers went.", tableName: "Mock")
        }
      }
      .typeStyle(.body)
      .padding()
      .frame(idealWidth: 280)
      .fixedSize(horizontal: false, vertical: true)
      .presentationCompactAdaptation(.popover)
    }
  }
}

private struct MovesNote: View {
  let moves: MockSectionMoves

  var body: some View {
    Group {
      if moves.reviewing {
        Text(
          "Review: you can go back to any question.", tableName: "Mock",
          comment: "A forward-only section's review")
      } else if moves.forwardOnly, moves.mustAnswer {
        Text(
          "Answer each question to move on. You can’t go back to it.", tableName: "Mock",
          comment: "A forward-only section that asks for an answer")
      } else if moves.forwardOnly {
        Text(
          "You can’t go back to a question once you move on.", tableName: "Mock",
          comment: "A forward-only section")
      } else if moves.mustAnswer {
        Text("Answer each question to move on.", tableName: "Mock", comment: "Answers required")
      }
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
  }
}

extension View {
  fileprivate func itemClock(run: MockRun, question: MockQuestion) -> some View {
    modifier(ItemClock(run: run, question: question))
  }
}

private struct ItemClock: ViewModifier {
  @State private var deadline: Date?
  let run: MockRun
  let question: MockQuestion

  func body(content: Content) -> some View {
    if let seconds = run.moves.itemSeconds {
      content
        .safeAreaInset(edge: .top) {
          if let deadline {
            HStack {
              Spacer()
              PlanDate.countdown(to: deadline)
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
                .accessibilityLabel(
                  Text(
                    "Time left for this question", tableName: "Mock",
                    comment: "A question's own clock"))
            }
            .scenePadding(.horizontal)
          }
        }
        .task(id: question.id) {
          // The question's clock counts from what it already spent, set once as it appears.
          let spent = Double(run.drafts[question.itemId]?.durationMs ?? 0) / 1000
          let end = Date.now.addingTimeInterval(max(0, Double(seconds) - spent))
          deadline = end
          try? await Task.sleep(for: .seconds(end.timeIntervalSinceNow))
          guard !Task.isCancelled else { return }
          run.timeOutQuestion()
        }
    } else {
      content
    }
  }
}

@MainActor
struct MockSectionCounts {
  /// Main's: every question counted as answered, essays included.
  var answered = 0
  var blank = 0
  var blankEssays = 0
  var essays = 0
  var unsure = 0
  var total = 0

  init(run: MockRun) {
    for question in run.questions {
      let draft = run.drafts[question.itemId]
      total += 1

      if draft?.unsure == true { unsure += 1 }

      if question.format == .essay {
        essays += 1
        if run.isCountedAsAnswered(question.itemId) { answered += 1 } else { blankEssays += 1 }
        continue
      }

      if run.isCountedAsAnswered(question.itemId) { answered += 1 } else { blank += 1 }
    }

    // A written test is all questions, so a blank one is a blank question.
    if essays == total {
      blank = blankEssays
      blankEssays = 0
    }
  }

  var leftOpen: String {
    var parts: [String] = []

    if blank > 0, unsure > 0 {
      parts.append(
        String(
          localized: "\(blank) questions are blank and you’re not sure of \(unsure).",
          table: "Mock",
          locale: .appLanguage,
          comment:
            "Before handing in a mock exam: how many of its questions are blank, or marked with the \"Not sure\" button. Both numbers are 1 or more."
        )
      )
    } else if blank > 0 {
      parts.append(
        String(
          localized: "\(blank) questions are blank.", table: "Mock",
          locale: .appLanguage,
          comment: "Before handing in a mock exam: how many of its questions are blank.")
      )
    } else if unsure > 0 {
      parts.append(
        String(
          localized: "You’re not sure of \(unsure) answers.", table: "Mock",
          locale: .appLanguage,
          comment:
            "Before handing in a mock exam: how many of its questions are blank, or marked with the \"Not sure\" button."
        )
      )
    }

    if blank == 0, unsure == 0, total > essays {
      parts.append(
        String(
          localized: "All questions answered", table: "Mock",
          comment: "Nothing left open when handing in"))
    }

    if blankEssays > 0 {
      parts.append(
        String(
          localized: "\(blankEssays) written questions are blank.", table: "Mock",
          locale: .appLanguage,
          comment:
            "Before handing in a mock exam with objective and written questions: how many written answers are blank."
        )
      )
    }

    return parts.joinedSentences()
  }
}

private struct MockAnswerSheet: View {
  let run: MockRun
  let view: MockView
  let isBeside: Bool
  let onHandIn: () -> Void
  let onPick: (Int) -> Void

  var body: some View {
    if isBeside {
      sheet
    } else {
      NavigationStack {
        sheet
          .navigationTitle(Text("Answer sheet", tableName: "Mock"))
          .navigationSubtitle(Text(verbatim: summary.joinedFacts()))
          .navigationBarTitleDisplayMode(.inline)
      }
    }
  }

  /// How many are answered, then how many the learner isn't sure of once there are any.
  private var summary: [String] {
    let counts = MockSectionCounts(run: run)
    return [String(localized: MockLabels.answered(counts.answered))]
      + (counts.unsure > 0
        ? [String(localized: MockLabels.unsure(counts.unsure))] : [])
  }

  private var sheet: some View {
    ZoonkList {
      if isBeside {
        VStack(alignment: .leading, spacing: 4) {
          Text("Answer sheet", tableName: "Mock")
            .typeStyle(.body.weight(.semibold))
            .accessibilityAddTraits(.isHeader)
          FactSegments(summary)
            .typeStyle(.note)
            .monospacedDigit()
            .foregroundStyle(.mutedForeground)
        }
      }

      Section {
        ForEach(Array(run.questions.enumerated()), id: \.element.id) { index, question in
          row(question, at: index)
        }
      } header: {
        SectionTitle(
          Text(
            "Questions", tableName: "Mock", comment: "[question-label] The answer sheet's questions"
          ))
      } footer: {
        if let tools = view.currentSection?.tools {
          SectionFooter {
            Label(tools, systemImage: "pencil.and.ruler")
          }
        }
      }

      if view.sections.count > 1 {
        Section {
          ForEach(view.sections, id: \.index) { section in
            LabeledContent {
              switch section.status {
              case .done:
                Text("Handed in", tableName: "Mock", comment: "A section handed in")
              case .current, .upcoming:
                let counts = section.status == .current ? MockSectionCounts(run: run) : nil
                let answered = counts?.answered ?? 0
                let total = counts?.total ?? (section.questions + section.essays)
                Text(
                  String(
                    localized: "\(answered) of \(total)", table: "Mock", locale: .appLanguage,
                    comment: "Answered questions of a section's total")
                )
                .monospacedDigit()
                .accessibilityLabel(
                  String(
                    localized: "\(answered) of \(total) answered", table: "Practice",
                    locale: .appLanguage))
              }
            } label: {
              Text(MockLabels.sectionTitle(section))
            }
            .typeWeight(section.status == .current ? .semibold : .regular)
          }
        } header: {
          SectionTitle(Text("Sections", tableName: "Mock", comment: "The mock's sections"))
        }
      }
    }
    .bottomSafeAreaBar {
      if !isBeside || run.position < run.questions.count - 1 {
        BusyButton(isBusy: run.busy == .submit, icon: .send, action: onHandIn) {
          Text("Hand in", tableName: "Mock", comment: "Hands in from the answer sheet")
        }
        .buttonStyle(.outline)
        .controlSize(.large)
        .buttonSizing(.flexible)
        .disabled(
          run.busy != .submit
            && (run.pending || !run.moves.canAdvance && run.position == run.questions.count - 1)
        )
        .scenePadding(.horizontal)
        .padding(.top, 10)
        .barFootRoom(10)
      }
    }
  }

  private func row(_ question: MockQuestion, at index: Int) -> some View {
    let draft = run.drafts[question.itemId]

    return MockSheetRow(
      name: question.format == .essay
        ? MockLabels.writtenPlace(question.writing, area: question.area)
        : String(
          localized: "Question \(question.number)", table: "Mock",
          locale: .appLanguage,
          comment: "A question by number"),
      answered: run.isCountedAsAnswered(question.itemId),
      unsure: draft?.unsure ?? false,
      isCurrent: index == run.position,
      canOpen: run.moves.canOpen(index) && !run.timeUp
    ) {
      onPick(index)
    }
  }
}

extension MockRun {
  func writtenTestPlace(of question: MockQuestion) -> (number: Int, total: Int)? {
    guard let place = question.writing?.place, place.total > 1 else { return nil }
    return (place.number, place.total)
  }
}

/// A question on the answer sheet: its number, whether it's answered or marked, and the one the
/// learner is on.
struct MockSheetRow: View {
  let name: String
  let answered: Bool
  let unsure: Bool
  let isCurrent: Bool
  let canOpen: Bool
  let onPick: () -> Void

  var body: some View {
    Button(action: onPick) {
      HStack {
        Text(name)
          .typeWeight(isCurrent ? .semibold : .regular)
          .foregroundStyle(.primary)

        Spacer()

        if unsure {
          Image(systemName: "bookmark.fill")
            .imageScale(.small)
            .foregroundStyle(.warning)
        }

        Image(systemName: answered ? "circle.fill" : "circle")
          .foregroundStyle(answered ? Color(.foreground) : .faint)
      }
    }
    .accessibilityLabel(
      unsure
        ? Text(
          "\(name), not sure", tableName: "Mock",
          comment:
            "A cell of the mock exam's answer sheet the learner marked with the \"Not sure\" button. %@ is \"Question 12\" or \"Written part\", so use a form that agrees with both."
        )
        : Text(name)
    )
    .accessibilityValue(answered ? MockAnswerMark.answered : MockAnswerMark.blank)
    .accessibilityAddTraits(isCurrent ? .isSelected : [])
    .disabled(!canOpen)
    .currentRow(isCurrent)
  }
}

private enum MockAnswerMark {
  static var answered: Text { Text("Answered", tableName: "Mock") }
  static var blank: Text { Text("Unanswered", tableName: "Mock") }
}
