import SwiftUI

extension ActivityRenderer {
  static let codeRunner = ActivityRenderer(
    template: "codeRunner", personalHints: true, continuesAfterCheck: true,
    grade: CodeRunnerFields.grade
  ) { (context: ActivityCanvasContext, fields: CodeRunnerFields) in
    if context.preview {
      CodeListing(code: fields.starterCode, language: fields.language)
    } else {
      CodeRunnerCanvas(context: context, fields: fields)
    }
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

    return ProgramOutput.same(output, fields.expectedOutput)
  }
}

struct CodeOutputDifference: Equatable {
  let output: Range<Int>?
  let expected: Range<Int>?

  static func comparing(_ output: String, expected: String) -> Self? {
    let actual = comparableRows(output)
    let target = comparableRows(expected)
    guard !actual.isEmpty else { return nil }

    for index in 0..<max(actual.count, target.count) {
      let printed = actual.indices.contains(index) ? actual[index] : nil
      let wanted = target.indices.contains(index) ? target[index] : nil
      if let printed, let wanted, printed.elementsEqual(wanted) {
        continue
      }

      let left = printed.map { Array($0) } ?? []
      let right = wanted.map { Array($0) } ?? []
      let prefix = zip(left, right).prefix { $0 == $1 }.count
      let suffix = zip(left.dropFirst(prefix).reversed(), right.dropFirst(prefix).reversed())
        .prefix { $0 == $1 }.count

      return Self(
        output: range(printed, in: output, prefix: prefix, suffix: suffix),
        expected: range(wanted, in: expected, prefix: prefix, suffix: suffix))
    }
    return nil
  }

  private static func comparableRows(_ text: String) -> [Substring.UnicodeScalarView] {
    let scalars = text.unicodeScalars
    let isVisible = { !ProgramOutput.javaScriptSpace.contains($0) }
    guard let first = scalars.firstIndex(where: isVisible),
      let last = scalars.lastIndex(where: isVisible)
    else {
      return []
    }

    return text[first..<scalars.index(after: last)].split(
      omittingEmptySubsequences: false, whereSeparator: { $0 == "\r" || $0 == "\n" || $0 == "\r\n" }
    )
    .map { row in
      let trailing = row.unicodeScalars.reversed().prefix { $0 == " " || $0 == "\t" }.count
      return row.unicodeScalars.dropLast(trailing)
    }
  }

  private static func range(
    _ row: Substring.UnicodeScalarView?, in text: String, prefix: Int, suffix: Int
  ) -> Range<Int>? {
    guard let row, row.count > prefix + suffix else { return nil }
    let scalars = text.unicodeScalars
    let offset = scalars.distance(from: scalars.startIndex, to: row.startIndex)
    return (offset + prefix)..<(offset + row.count - suffix)
  }
}

/// Shown in the hint note the moment a run settles, with values as inline code.
extension CodeRunHint {
  var text: String {
    switch self {
    case .authored(let feedback):
      feedback
    case .inputNotRead:
      String(
        localized:
          "Your program never read the Input. Read it in your code instead of typing the value yourself.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint after a run that ignored the activity's Input")
    case .inputPartlyRead(let read, let count):
      String(
        localized: "Your program read \(read) of the \(count) Input lines.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint after a run that read only some of the Input's lines")
    case .missing(let line, let expected):
      String(
        localized: "Output line \(line) is missing. `\(expected)` is expected there.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the program printed fewer lines than expected")
    case .missingBlank(let line):
      String(
        localized: "Output line \(line) is missing. A blank line is expected there.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the program stopped printing where a blank line was expected")
    case .extra(let line, let actual):
      String(
        localized: "Output line \(line), `\(actual)`, is one line more than expected.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the program printed more lines than expected")
    case .extraBlank(let line):
      String(
        localized: "Output line \(line) is a blank line more than expected.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the program printed one more line than expected, and it's blank")
    case .blank(let line, let expected):
      String(
        localized: "Output line \(line) is blank, but `\(expected)` is expected.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the program printed an empty line where text was expected")
    case .shouldBeBlank(let line, let actual):
      String(
        localized: "Output line \(line) should be blank, but it’s `\(actual)`.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the program printed text where an empty line was expected")
    case .decimal(let line, let actual, let expected):
      String(
        localized: """
          Output line \(line) is `\(actual)`, but `\(expected)` is expected. \
          Same number with a decimal point: print it as a whole number.
          """,
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the program printed a whole number with a decimal point")
    case .numberFormat(let line, let actual, let expected):
      String(
        localized: """
          Output line \(line) is `\(actual)`, but `\(expected)` is expected. \
          Same number, written another way.
          """,
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the program printed the expected number in another form")
    case .spacing(let line, let actual, let expected):
      String(
        localized: """
          Output line \(line) is `\(actual)`, but `\(expected)` is expected. \
          Only the spaces differ.
          """,
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the printed line differs from the expected one only in spaces")
    case .letterCase(let line, let actual, let expected):
      String(
        localized: """
          Output line \(line) is `\(actual)`, but `\(expected)` is expected. \
          Only capital letters differ.
          """,
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the printed line differs from the expected one only in capital letters")
    case .differs(let line, let actual, let expected):
      String(
        localized: "Output line \(line) is `\(actual)`, but `\(expected)` is expected.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "Hint: the first printed line that differs from the expected one")
    }
  }
}

extension ActivityAnswer {
  /// A run on our servers names its `runID`, so the server grades the output it measured.
  static func output(_ output: String, runID: String? = nil, source: String? = nil)
    -> ActivityAnswer
  {
    var answer: [String: JSONValue] = ["kind": .string("output"), "output": .string(output)]
    answer["source"] = source.map(JSONValue.string)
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

  @Environment(ActivityWork.self) private var work: ActivityWork?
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

  private var isExploring: Bool {
    context.phase == .explore
  }

  private var canRevealSolution: Bool {
    context.phase == .checked(isCorrect: false)
      && (hints != nil || context.answer?.kind == "revealed")
  }

  private var revealed: Bool { context.phase.isChecked && context.answer?.kind == "revealed" }

  private var showsWorkingCode: Bool {
    get { canRevealSolution && (revealed != toggled) }
    nonmutating set { toggled = newValue != revealed }
  }

  private var ownLines: [String] {
    if context.phase.isChecked, case .string(let source) = context.answer?.value["source"] {
      return source.components(separatedBy: "\n")
    }
    let reopenedRight =
      context.phase.isChecked && context.answer?.kind == "output" && matches && edits.isEmpty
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

  /// Only a run that finished can match: one an error stopped may have printed the expected text
  /// before it failed.
  private var matches: Bool {
    run.map { $0.stop == .done && ProgramOutput.same($0.output, fields.expectedOutput) } ?? false
  }

  private var runHint: CodeRunHint? {
    guard let run, showsRunFeedback else { return nil }
    return CodeRunHint.of(
      expected: fields.expectedOutput, output: run.output, input: fields.inputLines,
      readLines: run.readLines, mistakes: fields.mistakes.map { ($0.output, $0.feedback) })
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
    VStack(alignment: .leading, spacing: 12) {
      codePanel

      if !fields.inputLines.isEmpty {
        ProgramInputField(
          text: Binding(
            get: { (showsWorkingCode ? nil : inputText) ?? ProgramInput.text(fields.inputLines) },
            set: { editInput($0) }),
          isEditable: !context.phase.isChecked, canReset: !context.phase.isChecked && isOwnInput,
          isFocused: $isEditingInput, reset: { editInput(nil) },
          focusedLine: context.phase.isChecked ? nil : hints?.focused(.input))
      }

      runControls(refusal: isRefusalLifted ? nil : refusal)

      CodeRunnerOutput(
        run: run, expectedOutput: expectedOutput,
        language: language, isStale: isStale, isInputStale: editorRun.isInputStale,
        isOwnInput: isOwnInput, isRunning: activeRun != nil, matches: matches,
        showsOutputDifference: showsRunFeedback && !revealed && !showsWorkingCode,
        revealed: revealed, showsSolution: showsWorkingCode,
        status: phaseLine, problem: problem)

      SandboxHints(context: context, running: activeRun != nil, authored: runHint?.text) {
        CodeHintRequest.code(edits: edits, input: input, run: isStale ? nil : run)
      }
      .onChange(of: runHint?.text, initial: true) { _, hint in work?.runHint = hint }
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
    .onChange(of: context.phase.isChecked) {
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
      canRun: !context.phase.isChecked && limit == nil,
      run: { startRun() },
      retry: retry,
      canRetry: !context.phase.isChecked,
      reset: resetAction,
      checked: context.phase.isChecked,
      showsWorkingCode: isExploring
        ? nil : Binding(get: { showsWorkingCode }, set: { showsWorkingCode = $0 }),
      offersWorkingCode: canRevealSolution,
      primary: !isExploring, limit: limit,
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
      .opacity(context.phase.isChecked ? 0 : 1)
      .accessibilityHidden(context.phase.isChecked)
    }
  }

  private var program: some View {
    let digits = String(lines.count).count
    let isWorkingCode = showsWorkingCode
    let original = ownLines
    let errorLine = isStale || isWorkingCode ? nil : run?.errorLine
    let colored = CodeHighlight.lines(of: lines.joined(separator: "\n"), language: fields.language)
    let deepest = lines.map { CodeLineText($0).indent }.max() ?? 0

    return CodeFrame {
      ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
        let number = index + 1

        let isYours = fields.editableLines.contains(number)
        let isEditable = isYours && !context.phase.isChecked

        let highlighted =
          isWorkingCode
          ? isYours && original.indices.contains(index) && !original[index].isSameProgram(as: line)
          : !context.phase.isChecked && hints?.focused(.line) == number
        CodeLine(
          number: number, digits: digits,
          tone: errorLine == number && !highlighted ? .error : isEditable ? .editable : .plain,
          highlighted: highlighted,
          spoken: isEditable ? nil : SpokenCode.line(line, number: number),
          field: isYours
        ) {
          if isYours {
            // Checked, it stays a field that can't change, holding the learner's room: as text, a
            // line is a fraction shorter and wraps elsewhere, and everything under it would move.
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
            .disabled(context.phase.isChecked)
          } else {
            CodeText(
              tokens: colored.indices.contains(index) ? colored[index] : [], deepest: deepest)
          }
        }
        .padding(.vertical, isYours ? 1 : 0)
      }
    }
  }

  /// A paste keeps to its line, as main's does. A field that stops editing writes its text back
  /// unchanged, which mustn't mark the run it just started as stale.
  private func edit(_ number: Int, _ value: String) {
    let line = value.filter { !$0.isNewline }

    guard !context.phase.isChecked, !line.isSameProgram(as: lines[number - 1]) else {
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

    guard !context.phase.isChecked, !EditorSource.sameInput(lines, typedInput) else {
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
    guard !context.phase.isChecked, activeRun == nil, refusal == nil || isRefusalLifted else {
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
    guard !isStale, result.stop != .unavailable, !isExploring, !context.phase.isChecked else {
      return
    }
    let comparable = result.stop == .done && !isOwnInput
    if comparable && ProgramOutput.same(result.output, fields.expectedOutput) {
      context.complete(.output(result.output, runID: result.runID, source: program))
      if let hints { UsageAnalytics.track(.activitySelfChecked(lessonID: hints.lessonID)) }
      return
    }
    if !isOwnInput || result.stop != .done { work?.progress(0, failed: true) }
    hints?.progress.finish(
      error: result.stop != .done,
      matches: comparable
        ? ProgramOutput.matchedLines(expected: fields.expectedOutput, output: result.output) : [])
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
  let matches: Bool
  let showsOutputDifference: Bool
  /// The step was answered with the Solution, so a run is neither right nor wrong anymore.
  let revealed: Bool
  let showsSolution: Bool
  /// What a run is doing, in the last output's place and room until the new one comes.
  let status: String?
  let problem: RunProblem?

  @ScaledMetric(relativeTo: .body) private var sideBySide: CGFloat = 448

  /// Main's `hidesOutput`: the output keeps its room with nothing in it beside the working code,
  /// which didn't print it, and after a solution revealed before any run.
  private var hidesOutput: Bool { showsSolution || (revealed && run == nil) }

  private var comparesCells: Bool { expectedOutput != nil }

  private var difference: CodeOutputDifference? {
    guard showsOutputDifference, let run, let expectedOutput else { return nil }
    return CodeOutputDifference.comparing(
      displayOutput(run.output), expected: displayOutput(expectedOutput))
  }

  var body: some View {
    let difference = difference

    VStack(alignment: .leading, spacing: 12) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .top, spacing: 0) {
          cells(difference)
        }
        .frame(
          minWidth: comparesCells ? sideBySide : 0,
          idealWidth: comparesCells ? sideBySide : 0, maxWidth: .infinity)

        VStack(alignment: .leading, spacing: 0) {
          cells(difference)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .activityBox()

      Group {
        // Once the solution is revealed there's no Run or input reset to point at, so the note
        // keeps its room with nothing in it.
        Group {
          if run != nil, isStale, !isRunning {
            ActivityCaption(
              isInputStale
                ? Text(
                  "You changed the input. Run it again to see the new output.",
                  tableName: "ActivitiesCode")
                : Text(
                  "You changed the code. Run it again to see the new output.",
                  tableName: "ActivitiesCode"))
          } else if run != nil, !isStale, isOwnInput, expectedOutput != nil {
            ActivityCaption(
              Text(
                "This output is for your input. Reset the input to check your answer.",
                tableName: "ActivitiesCode"))
          }
        }
        .opacity(revealed ? 0 : 1)
        .accessibilityHidden(revealed)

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

  /// A divider between them runs down beside a row and across under a stacked cell.
  @ViewBuilder
  private func cells(_ difference: CodeOutputDifference?) -> some View {
    cell(status: status) {
      Text("Output", tableName: "ActivitiesCode")
    } content: {
      printed(underline: difference?.output)
        .opacity(hidesOutput ? 0 : 1)
        .accessibilityHidden(hidesOutput)
    }
    .opacity(!showsSolution && isStale && run != nil ? 0.6 : 1)

    if let expectedOutput {
      Divider()

      cell {
        Text("Expected", tableName: "ActivitiesCode")
      } content: {
        ProgramOutputText(
          text: displayOutput(expectedOutput), underlineScalars: difference?.expected)
      }
    }
  }

  private var outputAnnouncement: String? {
    guard let run, !isStale else {
      return nil
    }

    let output =
      ProgramOutput.isBlank(run.output)
      ? String(localized: Self.nothingPrinted) : displayOutput(run.output)
    let stop = stopMessage(run).map { String($0.characters) }
    return [output, stop].compactMap { $0 }.joined(separator: "\n")
  }

  private func cell(
    status: String? = nil,
    @ViewBuilder label: () -> some View, @ViewBuilder content: () -> some View
  ) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      label()
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)

      ZStack(alignment: .topLeading) {
        content()
          .opacity(status == nil ? 1 : 0)
          .accessibilityHidden(status != nil)

        if let status {
          Text(verbatim: status)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }

  /// Revealed, or beside the working code, the learner's last run is neither right nor wrong, and
  /// so is a run that didn't finish.
  @ViewBuilder
  private func printed(underline: Range<Int>?) -> some View {
    if let run {
      if ProgramOutput.isBlank(run.output) {
        Text(Self.nothingPrinted)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      } else if run.stop == .done, expectedOutput != nil, !isStale, !isOwnInput, !revealed,
        !showsSolution
      {
        ProgramOutputText(text: displayOutput(run.output), underlineScalars: underline)
          .foregroundStyle(matches ? Color.successText : .destructiveText)
          .accessibilityValue(
            matches
              ? Text(
                "Matches the expected output", tableName: "ActivitiesCode",
                comment: "VoiceOver: the program printed what it should")
              : Text(
                "Doesn’t match the expected output", tableName: "ActivitiesCode",
                comment: "VoiceOver: the program printed something else"))
      } else {
        ProgramOutputText(text: displayOutput(run.output))
      }
    } else {
      Text("Run the code to see it", tableName: "ActivitiesCode")
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }

  private func displayOutput(_ text: String) -> String {
    text.last == "\n" || text.last == "\r\n" || text.last == "\r" ? String(text.dropLast()) : text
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
