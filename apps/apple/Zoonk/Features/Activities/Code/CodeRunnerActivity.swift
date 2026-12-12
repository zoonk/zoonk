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

    return sameOutput(output, fields.expectedOutput)
  }

  /// Output compares the way core grades it: trailing spaces and blank lines don't count, and the
  /// rest compares byte for byte, so "é" printed as one character isn't "e" with an accent.
  static func sameOutput(_ first: String, _ second: String) -> Bool {
    normalize(first).isSameProgram(as: normalize(second))
  }

  static func isBlankOutput(_ output: String) -> Bool {
    output.unicodeScalars.allSatisfy(javaScriptSpace.contains)
  }

  /// Core's `normalizeProgramOutput`, with JavaScript's line ends and `trim`, whose whitespace
  /// isn't Foundation's.
  static func normalize(_ output: String) -> String {
    output.replacingOccurrences(
      of: "[\\t ]+(?=[\\n\\r\\u2028\\u2029]|\\z)", with: "", options: .regularExpression
    )
    .trimmingCharacters(in: javaScriptSpace)
  }

  fileprivate static let javaScriptSpace = CharacterSet(
    charactersIn:
      "\t\n\u{0B}\u{0C}\r \u{A0}\u{1680}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}"
  )
  .union(CharacterSet(charactersIn: "\u{2000}"..."\u{200A}"))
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
    let isVisible = { !CodeRunnerFields.javaScriptSpace.contains($0) }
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

  @Environment(\.codeRuns) private var codeRuns
  @State private var runner: CodeProgramRunner?
  @ActivityState("edits") private var edits: [Int: EditorSource] = [:]
  @ActivityState private var run: CodeProgramRun?
  @ActivityState("showsWorkingCode") private var showsWorkingCode = false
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
  }

  /// A right answer opened again keeps only its output, so the program that prints it is the
  /// solution, as main's is.
  private var lines: [String] {
    let reopenedRight = isChecked && matches && edits.isEmpty

    if canRevealSolution && showsWorkingCode {
      return fields.solution.components(separatedBy: "\n")
    }

    return (isExploring || reopenedRight ? fields.solution : fields.starterCode)
      .components(separatedBy: "\n").enumerated()
      .map { edits[$0.offset + 1]?.text ?? $0.element }
  }

  private var code: String {
    lines.joined(separator: "\n")
  }

  private var isStale: Bool { editorRun.isStale }

  /// The lines the field holds.
  private var typedInput: [String] {
    inputText.map(ProgramInput.lines) ?? fields.inputLines
  }

  /// What the program reads: once checked, the activity's, which the answer ran on.
  private var input: [String] {
    isChecked ? fields.inputLines : ProgramInput.runLines(typedInput, activity: fields.inputLines)
  }

  /// The server grades only a run on the activity's input, so a run on the learner's own shows
  /// what it printed and answers nothing.
  private var isOwnInput: Bool {
    !EditorSource.sameInput(input, fields.inputLines)
  }

  private var matches: Bool {
    run.map { CodeRunnerFields.sameOutput($0.output, fields.expectedOutput) } ?? false
  }

  private var mistake: String? {
    guard let run, showsRunFeedback else { return nil }
    return fields.mistakes.first { CodeRunnerFields.sameOutput($0.output, run.output) }?.feedback
  }

  /// A miss keeps its hint after the check, since the output it describes stays on screen; the
  /// marks on the output go, as main's do.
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
        message: LocalizedStringResource("We couldn't run your code.", table: "ActivitiesCode"),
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

    VStack(alignment: .leading, spacing: 12) {
      codePanel

      if !fields.inputLines.isEmpty {
        ProgramInputField(
          text: Binding(
            get: { (isChecked ? nil : inputText) ?? ProgramInput.text(fields.inputLines) },
            set: { editInput($0) }),
          isEditable: !isChecked, canReset: !isChecked && isOwnInput, isFocused: $isEditingInput,
          reset: { editInput(nil) })
      }

      runControls(refusal: isRefusalLifted ? nil : refusal)

      CodeRunnerOutput(
        run: run, expectedOutput: expectedOutput,
        language: language, isStale: isStale, isInputStale: editorRun.isInputStale,
        isOwnInput: isOwnInput, isRunning: activeRun != nil, matches: matches,
        mistake: mistake, showsOutputDifference: showsRunFeedback && mistake == nil && !isChecked,
        status: phaseLine, problem: problem)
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

  /// A refusal's own way on takes Run's place, as Try again does; with none, Run stays, disabled,
  /// until the refusal lifts, with the notice under it. Checked, Run and the notice stay, so
  /// nothing moves at the verdict, and after a miss the working code's toggle takes Start over's
  /// place, and the bar takes back the place a way on took, in the room the taller of the two
  /// holds from the start.
  private func runControls(refusal limit: HelpLimit?) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      if let limit, limit.hasWayOn {
        ZStack(alignment: .topLeading) {
          runBar(limit: limit)
            .opacity(canRevealSolution ? 1 : 0)
            .disabled(!canRevealSolution)
            .accessibilityHidden(!canRevealSolution)

          LimitNotice(limit: limit, kind: .runs, actionSize: .large)
            .opacity(canRevealSolution ? 0 : 1)
            .disabled(canRevealSolution)
            .accessibilityHidden(canRevealSolution)
        }
      } else {
        runBar(limit: limit)

        if let limit {
          LimitNotice(limit: limit, kind: .runs, actionSize: .large)
        }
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
      canReset: !isChecked,
      showsWorkingCode: isExploring ? nil : $showsWorkingCode,
      offersWorkingCode: canRevealSolution,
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
    let isWorkingCode = canRevealSolution && showsWorkingCode
    let errorLine = isStale || isWorkingCode ? nil : run?.errorLine
    let colored = CodeHighlight.lines(of: lines.joined(separator: "\n"), language: fields.language)
    let deepest = lines.map { CodeLineText($0).indent }.max() ?? 0

    return CodeFrame {
      ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
        let number = index + 1

        let isYours = fields.editableLines.contains(number)
        let isEditable = isYours && !isChecked

        CodeLine(
          number: number, digits: digits,
          tone: errorLine == number ? .error : isEditable ? .editable : .plain,
          spoken: isEditable ? nil : SpokenCode.line(line, number: number),
          field: isYours
        ) {
          if isYours {
            // Return runs the program. Checked, it stays a field that can't change: as text, a
            // line is a fraction shorter, and everything under it would move up.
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
              onSubmit: startRun, onCheck: checkRun
            )
            .disabled(isChecked)
          } else {
            CodeText(
              tokens: colored.indices.contains(index) ? colored[index] : [], deepest: deepest)
          }
        }
        .padding(.vertical, isYours ? 2 : 0)
      }
    }
  }

  /// A paste keeps to its line, as main's does. A field that stops editing writes its text back
  /// unchanged, which mustn't mark the run it just started as stale.
  private func edit(_ number: Int, _ value: String) {
    let line = value.filter { !$0.isNewline }

    guard !line.isSameProgram(as: lines[number - 1]) else {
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
    edits = [:]
    inputText = nil
    run = nil
    editorRun = EditorRun()
    if refusal == nil {
      issue = nil
    }
    context.setAnswer(nil)
  }

  private func checkRun() {
    guard !isChecked, !isStale, case .interaction = context.check, let answer = context.answer
    else {
      return
    }

    editingLine = nil
    context.complete(answer)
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
    editorRun.edit(code, input: input)
    settle()
  }

  private func settle() {
    guard let run, !isStale, run.stop != .unavailable, !isOwnInput else {
      context.setAnswer(nil)
      return
    }

    context.setAnswer(.output(run.output, runID: run.runID))
  }

  private func startRun() {
    guard !isChecked, activeRun == nil, refusal == nil || isRefusalLifted else {
      return
    }

    let id = UUID()
    let program = code
    let programInput = input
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
    settle()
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
  let mistake: String?
  let showsOutputDifference: Bool
  /// What a run is doing, in the last output's place and room until the new one comes.
  let status: String?
  let problem: RunProblem?

  @ScaledMetric(relativeTo: .body) private var sideBySide: CGFloat = 448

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
          minWidth: expectedOutput == nil ? 0 : sideBySide,
          idealWidth: expectedOutput == nil ? 0 : sideBySide, maxWidth: .infinity)

        VStack(alignment: .leading, spacing: 0) {
          cells(difference)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .activityBox()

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

        if let mistake {
          LessonRichText(mistake)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }
      }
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
    }
    .opacity(isStale && run != nil ? 0.6 : 1)

    if let expectedOutput {
      Divider()

      cell {
        Text(
          "Expected", tableName: "ActivitiesCode")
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
      CodeRunnerFields.isBlankOutput(run.output)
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

  @ViewBuilder
  private func printed(underline: Range<Int>?) -> some View {
    if let run {
      if CodeRunnerFields.isBlankOutput(run.output) {
        Text(Self.nothingPrinted)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      } else if expectedOutput != nil && !isStale && !isOwnInput {
        ProgramOutputText(text: displayOutput(run.output), underlineScalars: underline)
          .foregroundStyle(matches ? Color.successText : .destructiveText)
          .accessibilityValue(
            matches
              ? Text(
                "Matches the expected output", tableName: "ActivitiesCode",
                comment: "VoiceOver: the program printed what it should")
              : Text(
                "Doesn't match the expected output", tableName: "ActivitiesCode",
                comment: "VoiceOver: the program printed something else"))
      } else {
        ProgramOutputText(text: displayOutput(run.output))
      }
    } else {
      Text(
        "Run the code to see it", tableName: "ActivitiesCode"
      )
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
