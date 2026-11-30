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
  let language: String
  let mistakes: [Mistake]
  let solution: String
  let starterCode: String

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

  /// Core's `normalizeProgramOutput`, with JavaScript's line ends and `trim`, whose whitespace
  /// isn't Foundation's.
  static func normalize(_ output: String) -> String {
    output.replacingOccurrences(
      of: "[\\t ]+(?=[\\n\\r\\u2028\\u2029]|\\z)", with: "", options: .regularExpression
    )
    .trimmingCharacters(in: javaScriptSpace)
  }

  private static let javaScriptSpace = CharacterSet(
    charactersIn:
      "\t\n\u{0B}\u{0C}\r \u{A0}\u{1680}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}"
  )
  .union(CharacterSet(charactersIn: "\u{2000}"..."\u{200A}"))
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

  /// A right answer opened again keeps only its output, so the program that prints it is the
  /// solution, as main's is.
  private var lines: [String] {
    let reopenedRight = isChecked && matches && edits.isEmpty

    return (isExploring || reopenedRight ? fields.solution : fields.starterCode)
      .components(separatedBy: "\n").enumerated()
      .map { edits[$0.offset + 1]?.text ?? $0.element }
  }

  private var code: String {
    lines.joined(separator: "\n")
  }

  private var isStale: Bool { editorRun.isStale }

  private var matches: Bool {
    run.map { CodeRunnerFields.sameOutput($0.output, fields.expectedOutput) } ?? false
  }

  private var mistake: String? {
    guard let run, !matches, !isExploring else {
      return nil
    }

    return fields.mistakes.first { CodeRunnerFields.sameOutput($0.output, run.output) }?.feedback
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

    VStack(alignment: .leading, spacing: 12) {
      GroupBox {
        program
      } label: {
        header
      }

      runControls(refusal: isRefusalLifted ? nil : refusal)

      CodeRunnerOutput(
        run: run, expectedOutput: expectedOutput,
        language: language, isStale: isStale, isRunning: activeRun != nil, matches: matches,
        mistake: mistake, status: phaseLine, problem: problem)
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

  /// A refusal's own way on takes Run's place, as Try again does; with none, Run stays, disabled,
  /// until the refusal lifts, with the notice under it. Checked, Run stays, disabled, so nothing
  /// moves at the verdict.
  private func runControls(refusal limit: HelpLimit?) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      if limit?.hasWayOn != true {
        CodeRunBar(
          status: needsRetry ? .failed : runtime,
          hasRun: run != nil, isExploring: isExploring, isRunning: activeRun != nil,
          canRun: !isChecked && limit == nil,
          run: { startRun() },
          retry: retry,
          reset: edits.isEmpty || isChecked ? nil : { reset() })
      }

      if let limit, !isChecked {
        LimitNotice(limit: limit, kind: .runs, actionSize: .large)
      }
    }
    // The notice leaves as a short break ends, so the bar, which stays, says that Run is back.
    .announcesStatus(
      refusal?.isShortBreak == true && isRefusalLifted
        ? String(localized: HelpLimit.tryAgainNow) : nil)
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
    let errorLine = isStale ? nil : run?.errorLine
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
          spoken: isEditable ? nil : SpokenCode.line(line, number: number)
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
                locale: .appLanguage, comment: "VoiceOver: a line of a program the learner edits"),
              deepest: deepest,
              onSubmit: startRun
            )
            .disabled(isChecked)
          } else {
            CodeText(
              tokens: colored.indices.contains(index) ? colored[index] : [], deepest: deepest)
          }
        }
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
    edits = [:]
    changed()
  }

  private func changed() {
    editorRun.edit(code)
    settle()
  }

  private func settle() {
    guard let run, !isStale, run.stop != .unavailable else {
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

      activeRun = nil

      switch outcome {
      case .finished(let result):
        show(result, ran: program)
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

  private func outcome(of code: String, run id: UUID) async -> CodeRunOutcome? {
    if let runner {
      return .finished(await runner.run(code))
    }

    let outcome = await codeRuns.run(
      CodeRuns.Request(
        code: code, language: language.id, id: requests.id(for: code),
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

  private func show(_ result: CodeProgramRun, ran program: String) {
    run = result
    editorRun.show(ran: program, current: code)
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
  /// A run answers the note that the code changed, which comes back only if the code changes again.
  let isRunning: Bool
  let matches: Bool
  let mistake: String?
  /// What a run is doing, in the last output's place and room until the new one comes.
  let status: String?
  let problem: RunProblem?

  /// Main's `@3xs`: the cells sit side by side while each half has room for its words, at any text
  /// size, and stack when not.
  @ScaledMetric(relativeTo: .body) private var sideBySide: CGFloat = 256

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .top, spacing: 0) {
          cells
        }
        .frame(
          minWidth: expectedOutput == nil ? 0 : sideBySide,
          idealWidth: expectedOutput == nil ? 0 : sideBySide, maxWidth: .infinity)

        VStack(alignment: .leading, spacing: 0) {
          cells
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .activityBox()

      if run != nil, isStale, !isRunning {
        ActivityCaption(
          Text(
            "You changed the code. Run it again to see the new output.",
            tableName: "ActivitiesCode",
            comment: "Under the output of a program the learner edited since running it"))
      }

      problem

      if let run, !isStale {
        if problem == nil {
          stopNotice(run)
        }

        // The marked line and its message already say what a compiler error with a line says.
        if !run.errorOutput.isEmpty, run.errorLine == nil {
          ScrollView(.horizontal) {
            Text(verbatim: run.errorOutput.trimmingCharacters(in: .newlines))
              .typeStyle(.data)
              .foregroundStyle(.mutedForeground)
          }
        }

        if let mistake {
          Label {
            RichInlineText(Self.notQuite + LessonRichText.typeset(mistake))
          } icon: {
            Image(systemName: "xmark.circle")
              .foregroundStyle(.destructive)
          }
          .typeStyle(.body)
        }
      }
    }
    .announcesStatus(status)
    .announcesStatus(outputAnnouncement)
  }

  /// A divider between them runs down beside a row and across under a stacked cell.
  @ViewBuilder
  private var cells: some View {
    cell(status: status) {
      Text("Output", tableName: "ActivitiesCode")
    } content: {
      printed
    }
    .opacity(isStale && run != nil ? 0.6 : 1)

    if let expectedOutput {
      Divider()

      cell {
        Text(
          "Expected", tableName: "ActivitiesCode", comment: "The output a program should print")
      } content: {
        outputText(expectedOutput)
      }
    }
  }

  private var outputAnnouncement: String? {
    guard let run, !isStale else {
      return nil
    }

    let output =
      run.output.isEmpty ? String(localized: Self.nothingPrinted) : trimmedOutput(run.output)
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
        HorizontalScroll {
          content()
        }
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
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder
  private var printed: some View {
    if let run {
      if run.output.isEmpty {
        Text(Self.nothingPrinted)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      } else if expectedOutput != nil && !isStale {
        outputText(run.output)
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
        outputText(run.output)
      }
    } else {
      Text(
        "Run the code to see it", tableName: "ActivitiesCode",
        comment: "Before a program's first run"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
    }
  }

  private func outputText(_ text: String) -> some View {
    Text(verbatim: trimmedOutput(text))
      .typeStyle(.programOutput)
      .textSelection(.enabled)
  }

  private func trimmedOutput(_ text: String) -> String {
    text.replacingOccurrences(of: "\\s+$", with: "", options: .regularExpression)
  }

  private static let nothingPrinted = LocalizedStringResource(
    "Nothing printed", table: "ActivitiesCode", comment: "A program ran without printing")

  /// Main's `NotQuiteLead`: the feedback's own line starts with it.
  private static var notQuite: RichInline {
    var lead = AttributedString(
      localized: LocalizedStringResource(
        "Not quite:", table: "ActivitiesCode",
        comment: "Before the feedback on the likely mistake behind a program's wrong output"))
    lead.inlinePresentationIntent = .stronglyEmphasized
    lead.foregroundColor = .destructiveText
    return RichInline(text: lead + AttributedString(" "))
  }

  @ViewBuilder
  private func stopNotice(_ run: CodeProgramRun) -> some View {
    if let message = stopMessage(run) {
      RunFailure(message, tone: .error)
    }
  }

  private func stopMessage(_ run: CodeProgramRun) -> AttributedString? {
    switch run.stop {
    case .error:
      guard let error = run.error.map(RunFailure.code) else {
        return nil
      }

      guard let line = run.errorLine else {
        return error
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
        table: "ActivitiesCode", comment: "A program printed past the output limit")
    case .done, .unavailable:
      return nil
    }
  }
}
