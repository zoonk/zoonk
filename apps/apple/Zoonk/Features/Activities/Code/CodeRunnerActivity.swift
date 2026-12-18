import SwiftUI

extension ActivityRenderer {
  static let codeRunner = ActivityRenderer(
    template: "codeRunner",
    grade: CodeRunnerFields.grade
  ) { context, fields in
    CodeRunnerCanvas(context: context, fields: fields)
  }
}

struct CodeRunnerFields: Decodable, Sendable {
  struct Mistake: Decodable, Sendable {
    let feedback: String
    let output: String
  }

  let editableLines: [Int]
  let expectedOutput: String
  let fileName: String?
  private let input: [String]?
  let language: String
  let mistakes: [Mistake]
  let solution: String
  let starterCode: String

  /// The lines the program reads, one per typed line; most programs read none.
  var inputLines: [String] { input ?? [] }

  static func grade(_ content: ActivityStepContent, _ answer: ActivityAnswer) -> Bool {
    guard let fields = try? content.fields(as: Self.self), let output = answer.output else {
      return false
    }

    return CodeOutputRow.sameOutput(output, fields.expectedOutput)
  }

}

extension ActivityAnswer {
  /// A run on our servers names its `runID`, so the server grades the output it measured.
  static func output(_ output: String, runID: String? = nil) -> ActivityAnswer {
    var answer: [String: JSONValue] = ["kind": .string("output"), "output": .string(output)]
    answer["runId"] = runID.map(JSONValue.string)
    return ActivityAnswer(value: .object(answer))
  }

  var output: String? {
    guard kind == "output", case .string(let output) = value["output"] else {
      return nil
    }

    return output
  }
}

private enum CodeRunIssue: Equatable {
  case offline, unavailable, tooLong
  case refused(HelpLimit)
}

private struct CodeRunnerCanvas: View {
  let context: ActivityCanvasContext
  let fields: CodeRunnerFields
  let language: CodeRunnerLanguage

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(CodeHints.self) private var hints: CodeHints?
  @Environment(\.codeRuns) private var codeRuns
  @State private var runner: CodeProgramRunner?
  @ActivityState("edits") private var edits: [Int: EditorSource] = [:]
  @ActivityState private var run: CodeProgramRun?
  @ActivityState("toggled") private var toggled = false
  /// The learner's own input, as typed; nil while it's the activity's.
  @ActivityState("input") private var inputText: String? = nil
  @FocusState private var isEditingInput: Bool
  /// The run in progress; a result for any other run is dropped.
  @State private var activeRun: UUID?
  @State private var runPhase = CodeRunPhase.starting
  /// A quick run ends before its steps would flash in the output.
  @State private var showsPhase = false
  @State private var issue: CodeRunIssue?
  @State private var isRefusalLifted = false
  /// A run that broke off is sent again under its request, so the server answers it once.
  @State private var requests = CodeRunRequests()
  @ActivityState("editorRun") private var editorRun = EditorRun()
  @State private var runtime: CodeRuntimeStatus
  @State private var runtimeAttempt = 0
  @State private var editingLine: Int?

  init(context: ActivityCanvasContext, fields: CodeRunnerFields) {
    self.context = context
    self.fields = fields
    let language = CodeRunnerLanguage(id: fields.language, descriptor: context.codeLanguage)
    self.language = language
    _runner = State(initialValue: language.interpreter.map { CodeProgramRunner(interpreter: $0) })
    _run = ActivityState(
      wrappedValue: context.answer?.output.map { CodeProgramRun(stop: .done, output: $0) }, "run")
    // JavaScript needs no download, so there's nothing to wait for.
    _runtime = State(initialValue: language.interpreter == .python ? .loading : .ready)
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  private var isExploring: Bool {
    context.phase == .explore
  }

  private var canRevealSolution: Bool {
    context.phase == .checked(isCorrect: false)
      && (hints != nil || context.answer?.kind == "revealed")
  }

  private var revealed: Bool { isChecked && context.answer?.kind == "revealed" }

  private var showsWorkingCode: Bool {
    get { canRevealSolution && (revealed != toggled) }
    nonmutating set { toggled = newValue != revealed }
  }

  private var ownLines: [String] {
    let reopenedRight = isChecked && context.answer?.kind == "output" && matches && edits.isEmpty
    return (isExploring || reopenedRight ? fields.solution : fields.starterCode)
      .components(separatedBy: "\n").enumerated()
      .map { edits[$0.offset + 1]?.text ?? $0.element }
  }

  private var lines: [String] {
    showsWorkingCode ? fields.solution.components(separatedBy: "\n") : ownLines
  }

  private var code: String {
    lines.joined(separator: "\n")
  }

  private var isStale: Bool { editorRun.isStale }

  /// The lines the field holds.
  private var typedInput: [String] {
    inputText.map(ProgramInput.lines) ?? fields.inputLines
  }

  private var input: [String] {
    showsWorkingCode
      ? fields.inputLines : ProgramInput.runLines(typedInput, activity: fields.inputLines)
  }

  /// The server grades only a run on the activity's input, so a run on the learner's own shows
  /// what it printed and answers nothing.
  private var isOwnInput: Bool {
    !EditorSource.sameInput(input, fields.inputLines)
  }

  private var matches: Bool {
    run.map { CodeOutputRow.sameOutput($0.output, fields.expectedOutput) } ?? false
  }

  private var mistake: String? {
    guard let run, showsRunFeedback else { return nil }
    return fields.mistakes.first { CodeOutputRow.sameOutput($0.output, run.output) }?.feedback
  }

  private var showsRunFeedback: Bool {
    run?.stop == .done && !matches && !isStale && !isExploring && !isOwnInput
  }

  private var refusal: HelpLimit? {
    if case .refused(let limit) = issue { limit } else { nil }
  }

  /// The connection and our servers are ours to fix, so Try again takes Run's place; the program's
  /// length is the learner's.
  private var problem: RunProblem? {
    switch issue {
    case .offline:
      RunProblem(
        message: LocalizedStringResource(
          "Running \(language.name) code needs a connection.", table: "ActivitiesCode"),
        tone: .neutral)
    case .unavailable:
      RunProblem(
        message: LocalizedStringResource("We couldn’t run your code.", table: "ActivitiesCode"),
        tone: .neutral)
    case .tooLong:
      RunProblem(
        message: LocalizedStringResource(
          "This program is too long to run. Shorten it and try again.", table: "ActivitiesCode"),
        tone: .error)
    case .refused, nil:
      runtime == .failed ? .runtimeFailed(language.name) : nil
    }
  }

  private var needsRetry: Bool {
    issue == .offline || issue == .unavailable || runtime == .failed
  }

  private var phaseLine: String? {
    guard showsPhase, activeRun != nil else {
      return nil
    }

    return (runner == nil ? runPhase : .onDevice(runtime)).line
  }

  var body: some View {
    let expectedOutput = isExploring ? nil : fields.expectedOutput
    let mistake = mistake

    VStack(alignment: .leading, spacing: 8) {
      codePanel

      if !fields.inputLines.isEmpty {
        ProgramInputField(
          text: Binding(
            get: { (showsWorkingCode ? nil : inputText) ?? ProgramInput.text(fields.inputLines) },
            set: { editInput($0) }),
          isEditable: !isChecked, canReset: !isChecked && isOwnInput, isFocused: $isEditingInput,
          reset: { editInput(nil) },
          reservesMarks: language.runsOnDevice,
          readLines: isStale || revealed || showsWorkingCode ? nil : run?.readLines,
          lineCount: input.count, focusedLine: isChecked ? nil : hints?.focused(.input))
      }

      runControls(refusal: isRefusalLifted ? nil : refusal)

      CodeRunnerOutput(
        run: run, expectedOutput: expectedOutput,
        language: language, isStale: isStale, isInputStale: editorRun.isInputStale,
        isOwnInput: isOwnInput, isRunning: activeRun != nil,
        focusedRow: isChecked ? nil : hints?.focused(.outputRow),
        revealed: revealed, showsSolution: showsWorkingCode,
        status: phaseLine, problem: problem)

      CodeHintNote(checked: isChecked, authored: mistake)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        verbatim: SpokenCode.runnerSummary(
          language: language.name, lineCount: lines.count, expectedOutput: expectedOutput))
    )
    .announcesStatus(refusal?.words(.runs).said)
    .task(id: refusal) {
      isRefusalLifted = false

      guard let lift = refusal?.breakEnd ?? refusal?.availableAt else {
        return
      }

      if (try? await Task.sleep(for: .seconds(max(0, lift.timeIntervalSinceNow)))) != nil {
        isRefusalLifted = true
      }
    }
    .task(id: runtimeAttempt) {
      guard language.interpreter == .python else {
        return
      }

      runtime = .loading
      runtime = await runner?.warmUp() ?? false ? .ready : .failed
    }
    .task(id: activeRun) {
      showsPhase = false

      guard activeRun != nil, (try? await Task.sleep(for: CodeRunPhase.shownAfter)) != nil else {
        return
      }

      showsPhase = true
    }
    // A run still going at Check ends unseen, so the answer keeps the output it was graded on.
    .onChange(of: isChecked) {
      activeRun = nil
    }
    .onDisappear {
      activeRun = nil
      runner?.close()
    }
  }

  private var codePanel: some View {
    GroupBox {
      program
    } label: {
      header
    }
  }

  private func runControls(refusal limit: HelpLimit?) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      runBar(limit: limit)
      if let limit, !limit.hasWayOn {
        LimitNotice(limit: limit, kind: .runs, actionSize: .large)
      }
    }
    // The notice leaves as a short break ends, so the bar, which stays, says that Run is back.
    .announcesStatus(
      refusal?.isShortBreak == true && isRefusalLifted
        ? String(localized: HelpLimit.tryAgainNow) : nil)
  }

  private func runBar(limit: HelpLimit?) -> some View {
    // Start over stays once checked, unable, as Run does: the bar keeps its shape at the check.
    let hasUndo = !edits.isEmpty || run != nil || isOwnInput
    let resetAction: (() -> Void)? = hasUndo ? { reset() } : nil

    return CodeRunBar(
      status: needsRetry ? .failed : runtime,
      hasRun: run != nil, isExploring: isExploring, isRunning: activeRun != nil,
      canRun: !isChecked && limit == nil,
      run: { startRun() },
      retry: retry,
      canRetry: !isChecked,
      reset: resetAction,
      checked: isChecked,
      showsWorkingCode: isExploring
        ? nil : Binding(get: { showsWorkingCode }, set: { showsWorkingCode = $0 }),
      offersWorkingCode: canRevealSolution,
      work: { CodeHintRequest.code(edits: edits, input: input, run: isStale ? nil : run) },
      complete: context.complete, primary: !isExploring, limit: limit,
      shortcut: nil)
  }

  private var header: some View {
    ViewThatFits(in: .horizontal) {
      HStack {
        fileName
        Spacer()
        yourLines
      }

      VStack(alignment: .leading, spacing: 4) {
        fileName
        yourLines
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
  }

  private var fileName: some View {
    Text(verbatim: fields.fileName ?? language.fileName ?? language.name)
      .typeStyle(.data)
  }

  /// Main's "Edit line 2": gone once checked, keeping its room so the header doesn't move.
  @ViewBuilder
  private var yourLines: some View {
    if !isExploring {
      let lines = fields.editableLines.map(String.init).formatted(.list(type: .and))

      Group {
        if fields.editableLines.count == 1 {
          Text("Edit line \(lines)", tableName: "ActivitiesCode")
        } else {
          Text("Edit lines \(lines)", tableName: "ActivitiesCode")
        }
      }
      .opacity(isChecked ? 0 : 1)
      .accessibilityHidden(isChecked)
    }
  }

  private var program: some View {
    let digits = String(lines.count).count
    let isWorkingCode = showsWorkingCode
    let original = ownLines
    let padding: CGFloat = 1
    let inset = CodeLineField.verticalInset(dynamicTypeSize, legibility: legibilityWeight) + padding
    let checkedPadding = inset * CGFloat(fields.editableLines.count) / CGFloat(lines.count)
    let errorLine = isStale || isWorkingCode ? nil : run?.errorLine
    let colored = CodeHighlight.lines(of: lines.joined(separator: "\n"), language: fields.language)
    let deepest = lines.map { CodeLineText($0).indent }.max() ?? 0

    return CodeFrame {
      ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
        let number = index + 1

        let isYours = fields.editableLines.contains(number)
        let isEditable = isYours && !isChecked

        let highlighted =
          isWorkingCode
          ? isYours && original.indices.contains(index) && !original[index].isSameProgram(as: line)
          : !isChecked && hints?.focused(.line) == number
        CodeLine(
          number: number, digits: digits,
          tone: errorLine == number && !highlighted ? .error : isEditable ? .editable : .plain,
          highlighted: highlighted,
          spoken: isEditable ? nil : SpokenCode.line(line, number: number),
          field: isEditable
        ) {
          if isEditable {
            CodeLineField(
              text: Binding(get: { line }, set: { edit(number, $0) }),
              isEditing: Binding(
                get: { editingLine == number },
                set: { editing in
                  if editing {
                    editingLine = number
                  } else if editingLine == number {
                    editingLine = nil
                  }
                }),
              tokens: colored.indices.contains(index) ? colored[index] : [],
              label: String(
                localized: "Line \(number), yours to edit", table: "ActivitiesCode",
                locale: .appLanguage),
              deepest: deepest,
              onSubmit: startRun
            )
          } else {
            CodeText(
              tokens: colored.indices.contains(index) ? colored[index] : [], deepest: deepest)
          }
        }
        .padding(.vertical, isChecked ? checkedPadding : isEditable ? padding : 0)
      }
    }
  }

  /// A paste keeps to its line, as main's does. A field that stops editing writes its text back
  /// unchanged, which mustn't mark the run it just started as stale.
  private func edit(_ number: Int, _ value: String) {
    let line = value.filter { !$0.isNewline }

    guard !isChecked, !line.isSameProgram(as: lines[number - 1]) else {
      return
    }

    edits[number] = EditorSource(line)
    changed()
  }

  private func reset() {
    guard activeRun == nil else {
      return
    }

    editingLine = nil
    isEditingInput = false
    hints?.change()
    edits = [:]
    inputText = nil
    run = nil
    editorRun = EditorRun()
    if refusal == nil {
      issue = nil
    }
    context.setAnswer(nil)
  }

  /// Nil goes back to the activity's input. A field that writes back what it shows changes nothing,
  /// and the activity's own lines typed again are the activity's input.
  private func editInput(_ text: String?) {
    let lines = text.map(ProgramInput.lines) ?? fields.inputLines

    guard !isChecked, !EditorSource.sameInput(lines, typedInput) else {
      return
    }

    inputText = EditorSource.sameInput(lines, fields.inputLines) ? nil : text
    changed()
  }

  private func changed() {
    hints?.change()
    editorRun.edit(code, input: input)
    context.setAnswer(nil)
  }

  private func startRun() {
    guard !isChecked, activeRun == nil, refusal == nil || isRefusalLifted else {
      return
    }

    let id = UUID()
    let program = code
    let programInput = input
    hints?.rerun()
    activeRun = id
    runPhase = .starting
    issue = nil
    // As on main, where Run takes focus from the code, the keyboard goes so the output shows.
    editingLine = nil
    isEditingInput = false

    Task {
      let outcome = await outcome(of: program, input: programInput, run: id)

      guard activeRun == id else {
        return
      }

      activeRun = nil

      switch outcome {
      case .finished(let result):
        show(result, ran: program, input: programInput)
      case .refused(let limit):
        issue = .refused(limit)
      case .offline:
        issue = .offline
      case .unavailable, .unanswered:
        issue = .unavailable
      case .tooLong:
        issue = .tooLong
      case nil:
        break
      }
    }
  }

  private func outcome(of code: String, input: [String], run id: UUID) async -> CodeRunOutcome? {
    if let runner {
      return .finished(await runner.run(code, input: input))
    }

    let outcome = await codeRuns.run(
      CodeRuns.Request(
        code: code, input: input, language: language.id,
        id: requests.id(for: code, input: input),
        phase: { phase in
          if activeRun == id {
            runPhase = phase
          }
        },
        keepWaiting: { activeRun == id }))

    requests.end(after: outcome)
    return outcome
  }

  private func retry() {
    if runner == nil {
      startRun()
    } else {
      runtimeAttempt += 1
    }
  }

  private func show(_ result: CodeProgramRun, ran program: String, input ran: [String]) {
    run = result
    editorRun.show(ran: program, input: ran, current: code, currentInput: input)
    // A worker a timeout ended reloads Pyodide on the next run, which can fail offline.
    if result.stop == .unavailable, language.interpreter == .python {
      runtime = .failed
    }
    guard !isStale, result.stop != .unavailable, !isExploring, !isChecked else { return }
    let comparable = result.stop == .done && !isOwnInput
    if comparable && CodeOutputRow.sameOutput(result.output, fields.expectedOutput) {
      context.complete(.output(result.output, runID: result.runID))
      if let hints { UsageAnalytics.track(.activitySelfChecked(lessonID: hints.lessonID)) }
      return
    }
    let rows =
      comparable
      ? CodeOutputRow.compare(expected: fields.expectedOutput, output: result.output) : []
    hints?.progress.finish(
      error: result.stop != .done, matches: Set(rows.filter { $0.matches == true }.map(\.id)))
  }
}

/// The expected output is part of the task, so it shows from the start.
private struct CodeRunnerOutput: View {
  let run: CodeProgramRun?
  /// Nil when there's no output to reach, as when the program is explored.
  let expectedOutput: String?
  let language: CodeRunnerLanguage
  let isStale: Bool
  /// Stale only because the input changed.
  let isInputStale: Bool
  /// The run read the learner's own input, so its output is neither right nor wrong.
  let isOwnInput: Bool
  /// A run answers the note that the code changed, which comes back only if the code changes again.
  let isRunning: Bool
  let focusedRow: Int?
  /// The step was answered with the Solution, so a run's notes are over.
  let revealed: Bool
  let showsSolution: Bool
  /// What a run is doing, in the last output's place and room until the new one comes.
  let status: String?
  let problem: RunProblem?

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      OutputComparison(
        expected: expectedOutput, run: run, isOwnInput: isOwnInput,
        isStale: isStale, focusedRow: focusedRow, revealed: revealed, showsSolution: showsSolution,
        status: status)
      Group {
        if !revealed, run != nil, isStale, !isRunning {
          ActivityCaption(
            isInputStale
              ? Text(
                "You changed the input. Run it again to see the new output.",
                tableName: "ActivitiesCode")
              : Text(
                "You changed the code. Run it again to see the new output.",
                tableName: "ActivitiesCode"))
        } else if !revealed, run != nil, !isStale, isOwnInput, expectedOutput != nil {
          ActivityCaption(
            Text(
              "This output is for your input. Reset the input to check your answer.",
              tableName: "ActivitiesCode"))
        }

        problem

        if let run, !isStale {
          if problem == nil {
            stopNotice(run)
          }

          // The marked line and its message already say what a compiler error with a line says.
          if !run.errorOutput.isEmpty, run.errorLine == nil {
            HorizontalScroll(keyboardScroll: true) {
              Text(verbatim: run.errorOutput.trimmingCharacters(in: .newlines))
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
            }
          }

        }
      }
      .opacity(showsSolution ? 0 : 1)
      .accessibilityHidden(showsSolution)
    }
    .announcesStatus(status)
    .announcesStatus(outputAnnouncement)
  }

  private var outputAnnouncement: String? {
    guard let run, !isStale else {
      return nil
    }

    let output =
      CodeOutputRow.isBlank(run.output)
      ? String(localized: Self.nothingPrinted) : run.output.trimmingCharacters(in: .newlines)
    let stop = stopMessage(run).map { String($0.characters) }
    return [output, stop].compactMap { $0 }.joined(separator: "\n")
  }

  private static let nothingPrinted = LocalizedStringResource(
    "Nothing printed", table: "ActivitiesCode")

  @ViewBuilder
  private func stopNotice(_ run: CodeProgramRun) -> some View {
    if let message = stopMessage(run) {
      RunFailure(message, tone: .error)
    }
  }

  private func stopMessage(_ run: CodeProgramRun) -> AttributedString? {
    switch run.stop {
    case .error:
      guard let diagnostic = run.error else {
        return nil
      }
      let error = RunFailure.code(diagnostic)

      guard let line = run.errorLine else {
        return error
      }

      if language.id == "python", DeviceInterpreter.hasPythonSyntaxHint(diagnostic) {
        return AttributedString(
          localized: """
            Line \(line). Check the punctuation and matching quotes on this line. \(error)
            """,
          table: "ActivitiesCode", locale: .appLanguage)
      }

      return AttributedString(
        localized: "Line \(line): \(error)", table: "ActivitiesCode",
        locale: .appLanguage, comment: "A program's error and the line it happened on")
    // Our servers stop a program's build and its run at different limits, so a time can't be named.
    case .timeout:
      guard let interpreter = language.interpreter else {
        return AttributedString(
          localized: "Stopped because it took too long. Is there a loop that never ends?",
          table: "ActivitiesCode")
      }

      return AttributedString(
        localized:
          "Stopped after \(interpreter.timeLimitSeconds) seconds. Is there a loop that never ends?",
        table: "ActivitiesCode", locale: .appLanguage, comment: "A program ran out of time")
    case .tooMuchOutput:
      return AttributedString(
        localized: "Stopped because it printed too much. Is there a loop that never ends?",
        table: "ActivitiesCode")
    case .done, .unavailable:
      return nil
    }
  }
}
