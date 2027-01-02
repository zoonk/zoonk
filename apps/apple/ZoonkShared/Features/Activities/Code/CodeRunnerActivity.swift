import SwiftUI

extension ActivityRenderer {
  static let codeRunner = ActivityRenderer(
    template: "codeRunner", panel: false, personalHints: true, continuesAfterCheck: true,
    endsWithResult: true, grade: CodeRunnerFields.grade
  ) { (context: ActivityCanvasContext, fields: CodeRunnerFields) in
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
  private let input: [String]?
  let language: String
  let mistakes: [Mistake]
  let solution: String
  let starterCode: String

  /// The lines the program reads: part of the case, so nothing here changes them.
  var inputLines: [String] { input ?? [] }

  static func grade(_ content: ActivityStepContent, _ answer: ActivityAnswer) -> Bool {
    guard let fields = try? content.fields(as: Self.self), let output = answer.output else {
      return false
    }

    return ProgramOutput.same(output, fields.expectedOutput)
  }
}

/// Said in the bar the moment a run settles, with values as inline code.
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

/// A program and the screen it prints on. The learner watches it run (`preview`), then changes a line
/// and runs it until it prints what it should.
private struct CodeRunnerCanvas: View {
  let context: ActivityCanvasContext
  let fields: CodeRunnerFields
  let language: CodeRunnerLanguage

  @Environment(CodeHints.self) private var hints: CodeHints?
  @Environment(\.helpLimitWords) private var limitWords
  @Environment(ActivityWork.self) private var work: ActivityWork?
  @Environment(\.codeRuns) private var codeRuns
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var runner: CodeProgramRunner?
  @ActivityState("edits") private var edits: [Int: EditorSource] = [:]
  @ActivityState private var run: CodeProgramRun?
  /// The run in progress; a result for any other run is dropped.
  @State private var activeRun: UUID?
  /// Every line has landed, so each gets its mark.
  @State private var isJudged = true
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
  @State private var touched = false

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

  private var isExploring: Bool { context.phase == .explore }
  private var isChecked: Bool { context.phase.isChecked }
  private var revealed: Bool { isChecked && context.answer?.kind == "revealed" }

  /// Nil where there's nothing to match: the learner only sees what the program does.
  private var expected: String? {
    isExploring || context.preview ? nil : fields.expectedOutput
  }

  private var lines: [String] {
    if revealed { return fields.solution.components(separatedBy: "\n") }
    if isChecked, case .string(let source) = context.answer?.value["source"] {
      return source.components(separatedBy: "\n")
    }
    let reopenedRight =
      isChecked && edits.isEmpty
      && context.answer?.output.map { ProgramOutput.same($0, fields.expectedOutput) } == true
    return (isExploring || reopenedRight ? fields.solution : fields.starterCode)
      .components(separatedBy: "\n").enumerated()
      .map { edits[$0.offset + 1]?.text ?? $0.element }
  }

  private var code: String { lines.joined(separator: "\n") }

  /// Editing puts the goal back, and so does the solution, which no run printed.
  private var shownRun: CodeProgramRun? {
    (editorRun.isStale && isJudged) || revealed ? nil : run
  }

  /// What it printed when the learner watched it, there before it runs again.
  private var outputBefore: String? {
    context.shown?.isDone == true && activeRun == nil ? fields.expectedOutput : nil
  }

  private var settledRun: CodeProgramRun? {
    isJudged && activeRun == nil ? shownRun : nil
  }

  private var refusal: HelpLimit? {
    if case .refused(let limit) = issue { limit } else { nil }
  }

  private var limit: HelpLimit? { isRefusalLifted ? nil : refusal }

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
    guard showsPhase, activeRun != nil, isJudged else { return nil }
    return (runner == nil ? runPhase : .onDevice(runtime)).line
  }

  private var action: ToolInBar.Action? {
    guard context.phase == .answering, limit?.hasWayOn != true else { return nil }
    return .run(isBusy: activeRun != nil, isDisabled: limit != nil, retries: needsRetry)
  }

  /// What a run that didn't come out right says: why it stopped, or the first thing it got wrong.
  private var words: ToolInBar.Said? {
    guard let run = settledRun, run.stop != .unavailable else { return nil }
    let word =
      run.stop == .done && ProgramOutput.isBlank(run.output)
      ? String(localized: "Nothing printed", table: "ActivitiesCode") : nil
    if let stopped = CodeStop.message(run, language: language) {
      return .init(word: word, line: stopped)
    }
    guard run.stop == .done, let expected,
      let hint = CodeRunHint.of(
        expected: expected, output: run.output, input: fields.inputLines,
        readLines: run.readLines, mistakes: fields.mistakes.map { ($0.output, $0.feedback) })
    else { return nil }
    return .init(word: word, text: hint.text)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Group {
        if context.preview { canvas } else { canvas.activityPanel() }
      }

      SandboxHints(context: context, running: activeRun != nil) {
        CodeHintRequest.code(edits: edits, input: fields.inputLines, run: settledRun)
      }
    }
    .toolAction(context.preview ? nil : action) { press() }
    .toolShown(context, action: action, isOver: settledRun != nil) { press() }
    .toolSaid(context.phase == .answering && !context.preview ? words : nil)
    .announcesStatus(refusal.flatMap { limitWords?.said($0, .runs) })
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
      isJudged = true
    }
    .onDisappear {
      activeRun = nil
      runner?.close()
    }
  }

  private var canvas: some View {
    VStack(alignment: .leading, spacing: 12) {
      GroupBox { program }

      if !fields.inputLines.isEmpty {
        ProgramInputBox(lines: fields.inputLines)
      }

      if isExploring {
        SandboxRunButton(
          hasRun: run != nil, isRunning: activeRun != nil, retries: needsRetry,
          run: startRun, retry: retry)
      }

      ProgramScreen(
        lines: ProgramOutput.screenLines(
          expected: expected, output: shownRun?.output ?? outputBefore),
        isGoal: expected != nil, isJudged: isJudged && shownRun != nil,
        // Only watched, the screen holds the room of what it'll print.
        room: context.preview
          ? ProgramOutput.screenLines(expected: fields.expectedOutput, output: nil).count : 1,
        status: phaseLine)

      if let limit, !isChecked {
        HelpLimitNotice(limit: limit, kind: .runs, actionSize: .large)
      }

      problem

      if let words, expected == nil, let line = words.line {
        RunFailure(line, tone: .error)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        verbatim: SpokenCode.runnerSummary(
          language: language.name, lineCount: lines.count, expectedOutput: expected)))
  }

  private var program: some View {
    let digits = String(lines.count).count
    let errorLine = settledRun?.errorLine
    let colored = CodeHighlight.lines(of: code, language: fields.language)
    let deepest = lines.map { CodeLineText($0).indent }.max() ?? 0

    return CodeFrame {
      ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
        let number = index + 1
        let isYours = !context.preview && fields.editableLines.contains(number)
        let isEditable = isYours && !isChecked
        let highlighted =
          revealed ? isYours : !isChecked && hints?.focused(.line) == number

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
                    touched = true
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
            .disabled(isChecked)
          } else {
            CodeText(
              tokens: colored.indices.contains(index) ? colored[index] : [], deepest: deepest)
          }
        }
        .padding(.vertical, isYours ? 1 : 0)
        .overlay(alignment: .topTrailing) {
          if showsHand, number == fields.editableLines.first {
            // Over the end of the first line to change, which is where the caret goes.
            ToolHand().offset(x: -40, y: 24)
          }
        }
        .zIndex(number == fields.editableLines.first ? 1 : 0)
      }
    }
  }

  private var showsHand: Bool {
    context.phase == .answering && !context.preview && !touched && edits.isEmpty && run == nil
  }

  /// A paste keeps to its line, as main's does. A field that stops editing writes its text back
  /// unchanged, which mustn't mark the run it just started as stale.
  private func edit(_ number: Int, _ value: String) {
    let line = value.filter { !$0.isNewline }

    guard !isChecked, !line.isSameProgram(as: lines[number - 1]) else {
      return
    }

    edits[number] = EditorSource(line)
    hints?.change()
    editorRun.edit(code)
    context.setAnswer(nil)
  }

  private func press() {
    if needsRetry { retry() } else { startRun() }
  }

  private func startRun() {
    guard !isChecked, activeRun == nil, refusal == nil || isRefusalLifted else {
      return
    }

    let id = UUID()
    let program = code
    hints?.rerun()
    touched = true
    activeRun = id
    runPhase = .starting
    issue = nil
    // As on main, where Run takes focus from the code, the keyboard goes so the output shows.
    editingLine = nil

    Task {
      let outcome = await outcome(of: program, run: id)

      guard activeRun == id else {
        return
      }

      if case .finished(let result) = outcome {
        await print(result, ran: program, run: id)
        return
      }

      activeRun = nil

      switch outcome {
      case .refused(let limit):
        issue = .refused(limit)
      case .offline:
        issue = .offline
      case .unavailable, .unanswered:
        issue = .unavailable
      case .tooLong:
        issue = .tooLong
      case .finished, nil:
        break
      }
    }
  }

  private func outcome(of code: String, run id: UUID) async -> CodeRunOutcome? {
    let input = fields.inputLines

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

  /// What it printed lands line by line, and only then is it judged.
  private func print(_ result: CodeProgramRun, ran program: String, run id: UUID) async {
    run = result
    isJudged = false
    editorRun.show(ran: program, current: code)

    let count = ProgramOutput.screenLines(expected: nil, output: result.output).count
    if !reduceMotion {
      try? await Task.sleep(for: .seconds(Double(count) * ProgramOutput.printPace(count)))
    }

    guard activeRun == id else { return }
    isJudged = true
    activeRun = nil
    judge(result, ran: program)
  }

  private func judge(_ result: CodeProgramRun, ran program: String) {
    // A worker a timeout ended reloads Pyodide on the next run, which can fail offline.
    if result.stop == .unavailable, language.interpreter == .python {
      runtime = .failed
    }
    guard !editorRun.isStale, result.stop != .unavailable, let expected, !isChecked else {
      return
    }
    if result.stop == .done, ProgramOutput.same(result.output, expected) {
      context.complete(.output(result.output, runID: result.runID, source: program))
      hints?.selfChecked()
      return
    }
    work?.progress(0, failed: true)
    hints?.progress.finish(
      error: result.stop != .done,
      matches: result.stop == .done
        ? ProgramOutput.matchedLines(expected: expected, output: result.output) : [])
  }
}

/// Why a run stopped before its end. Nil for one that finished.
@MainActor
private enum CodeStop {
  static func message(_ run: CodeProgramRun, language: CodeRunnerLanguage) -> AttributedString? {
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

/// What a program shows, in one place: the lines it has to print wait there, and a run's own lines
/// land on them, one after another. A line that came out different keeps the one it should be under
/// it. With nothing to match (`isGoal` false), it only shows what was printed.
private struct ProgramScreen: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @ScaledMetric(relativeTo: .callout) private var lineHeight = 24
  @ScaledMetric(relativeTo: .callout) private var markWidth = 16

  let lines: [ProgramOutput.ScreenLine]
  let isGoal: Bool
  let isJudged: Bool
  /// The rows it holds before anything is printed, so what's printed moves nothing.
  let room: Int
  /// What the run is doing, while it takes long enough to notice.
  let status: String?

  private var hasRun: Bool { lines.contains { $0.printed != nil } }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if isGoal {
        Group {
          if hasRun {
            Text(
              "It printed", tableName: "ActivitiesCode",
              comment: "Over the lines a learner's program just printed.")
          } else {
            Text(
              "It should print", tableName: "ActivitiesCode",
              comment: "Over the lines a learner's program has to print, before they run it.")
          }
        }
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)
      }

      ZStack(alignment: .topLeading) {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
            row(line, delay: Double(index) * ProgramOutput.printPace(lines.count))
          }
        }
        .frame(
          maxWidth: .infinity, minHeight: CGFloat(room) * lineHeight, alignment: .topLeading
        )
        .environment(\.layoutDirection, .leftToRight)
        .opacity(status == nil ? 1 : 0)
        .accessibilityHidden(status != nil)

        if let status {
          Text(verbatim: status)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
      }
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(
      Color(.foreground).opacity(0.06),
      in: .rect(cornerRadius: Radius.xl, style: .continuous)
    )
    .overlay {
      RoundedRectangle(cornerRadius: Radius.xl, style: .continuous).strokeBorder(Color(.border))
    }
    .accessibilityElement(children: .combine)
    .announcesStatus(status)
    .announcesStatus(isJudged ? printed : nil)
  }

  private var printed: String {
    lines.compactMap(\.printed).joined(separator: "\n")
  }

  @ViewBuilder
  private func row(_ line: ProgramOutput.ScreenLine, delay: Double) -> some View {
    let isMissing =
      line.expected != nil
      && (line.printed == nil || (isGoal && isJudged && !line.isRight))

    if let printed = line.printed {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        if isGoal {
          Image(systemName: line.isRight ? "checkmark" : "xmark")
            .typeStyle(.meta.weight(.semibold))
            .foregroundStyle(line.isRight ? Color.successText : .destructiveText)
            .opacity(isJudged ? 1 : 0)
            .frame(width: markWidth)
            .accessibilityHidden(true)
        }
        Text(verbatim: printed.isEmpty ? "\u{200B}" : printed)
          .typeStyle(.code)
          .frame(maxWidth: .infinity, minHeight: lineHeight, alignment: .leading)
      }
      .transition(.identity)
      .modifier(Lands(delay: reduceMotion ? nil : delay, printed: printed))
    }

    if isMissing, let expected = line.expected {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        Circle()
          .strokeBorder(
            Color(.mutedForeground).opacity(0.6), style: StrokeStyle(lineWidth: 1, dash: [2, 2])
          )
          .frame(width: 10, height: 10)
          .frame(width: markWidth)
          .accessibilityHidden(true)
        Text(verbatim: expected.isEmpty ? "\u{200B}" : expected)
          .typeStyle(.code)
          .foregroundStyle(.mutedForeground)
          .frame(maxWidth: .infinity, minHeight: lineHeight, alignment: .leading)
          .accessibilityLabel(
            Text(
              "Expected: \(expected)", tableName: "ActivitiesCode",
              comment: "VoiceOver: a line the program still has to print"))
      }
    }
  }
}

/// A printed line lands after the ones over it.
private struct Lands: ViewModifier {
  @State private var hasLanded = false

  let delay: Double?
  let printed: String

  func body(content: Content) -> some View {
    content
      .opacity(hasLanded || delay == nil ? 1 : 0)
      .task {
        guard let delay else { return }
        try? await Task.sleep(for: .seconds(delay))
        withAnimation(.easeOut(duration: 0.15)) { hasLanded = true }
      }
  }
}
