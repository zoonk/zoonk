import SwiftUI

/// The problem over a pattern to write, its codes and dates kept whole.
struct PatternTaskText: View {
  let task: String
  let content: ActivityStepContent

  var body: some View {
    let fields = try? content.fields(as: PatternTesterFields.self)
    LessonRichText(task, literalNumbers: fields?.isRegex == true)
      .typeStyle(.lessonContext)
  }
}

/// What a tested pattern got wrong: it can't be read yet, or the first example that came out other.
private enum PatternMiss {
  case reading(PatternFormula.Reading)
  case result(PatternTesterFields.Example, value: Double?)
  case matched(String)
  case unmatched(String)
  case unfinished, unsafe
  /// The device couldn’t run it, which says nothing about the pattern.
  case untested
}

/// What a test of the pattern found, kept with the pattern it tested.
private struct TestedPattern {
  let pattern: String
  var formula: [PatternFormula.Result]?
  var regex: PatternRegex.Results?
  var miss: PatternMiss?
}

/// A pattern or a formula to write, tested when the learner asks: each example then shows what it
/// did with it. In an explanation it's already written, and what they change is tested as they go.
struct PatternTesterCanvas: View {
  let context: ActivityCanvasContext
  let fields: PatternTesterFields

  @ActivityState private var pattern: String
  @State private var selection: TextSelection?
  @FocusState private var isFocused: Bool
  @State private var tested: TestedPattern?
  @State private var testing: UUID?
  @State private var tests = 0
  @State private var regexPreview = PatternRegexPreview()
  @ScaledMetric(relativeTo: .callout) private var regexLineHeight = 23.0

  init(context: ActivityCanvasContext, fields: PatternTesterFields) {
    self.context = context
    self.fields = fields

    let answered = context.answer.flatMap { try? $0.decode(as: PatternTesterAnswer.self) }?.pattern
    _pattern = ActivityState(
      wrappedValue: context.phase == .explore || context.answer?.kind == "revealed"
        ? fields.solution : answered ?? "", "pattern")
  }

  /// A formula of only spaces is empty; a regex of spaces is a pattern, as on web.
  private var isEmpty: Bool {
    pattern.trimmingCharacters(in: ProgramOutput.javaScriptSpace).isEmpty
  }

  private var shown: TestedPattern? { tested?.pattern == pattern ? tested : nil }

  private var isUntested: Bool { if case .untested = shown?.miss { true } else { false } }

  private var miss: PatternMiss? { context.phase == .answering ? shown?.miss : nil }

  private var said: ToolInBar.Said? {
    guard let miss else { return nil }
    var said =
      isUntested
      ? ToolInBar.Said(tone: .neutral, word: words(for: miss), line: nil)
      : ToolInBar.Said(text: words(for: miss))
    said.attempt = tests
    return said
  }

  var body: some View {
    ChartsCanvas {
      if !context.isPractice, context.phase != .explore {
        LessonRichText(fields.task, literalNumbers: fields.isRegex)
          .typeStyle(.snugReading.weight(.medium))
      }

      VStack(alignment: .leading, spacing: 8) {
        field

        CodeSnippetBar(
          snippets: snippetList,
          label: Text("Symbols", tableName: "ActivitiesCharts"),
          isEnabled: !context.phase.isChecked
        ) { snippet in
          snippet.insert(into: &pattern, selection: &selection)
        }
      }

      examples
    }
    .practiceProgress(0, failed: miss != nil && !isUntested)
    .toolAction(
      context.phase == .answering
        ? .init(
          title: LocalizedStringResource(
            "Test it", table: "ActivitiesCharts",
            comment: "Tries the pattern or formula the learner wrote on the examples."),
          plays: true, isBusy: testing != nil, isDisabled: isEmpty) : nil
    ) { startTest() }
    .toolSaid(said)
    .task(id: testing) {
      guard testing != nil else { return }
      let next = await test(pattern)
      guard !Task.isCancelled else { return }
      testing = nil
      // What they went on writing while it ran hasn't been tested yet.
      guard next.pattern == pattern else { return }
      tests += 1
      tested = next
      if next.miss == nil,
        let answer = try? ActivityAnswer(encoding: PatternTesterAnswer(pattern: next.pattern))
      {
        context.complete(answer)
      }
    }
    // What's already written shows what it does: an explanation's pattern, or a checked one.
    .task(id: context.phase == .answering ? nil : pattern) {
      guard context.phase != .answering, !pattern.isEmpty else { return }
      let next = await test(pattern)
      if !Task.isCancelled { tested = next }
    }
    .onDisappear { regexPreview.close() }
  }

  private func startTest() {
    guard !isEmpty, testing == nil else { return }
    isFocused = false
    testing = UUID()
  }

  private func test(_ pattern: String) async -> TestedPattern {
    var tested = TestedPattern(pattern: pattern)

    switch fields {
    case .formula(let formula):
      let reading = PatternFormula.readFormula(pattern, names: formula.names)
      guard reading == .readable else {
        tested.miss = .reading(reading)
        return tested
      }
      let results = PatternFormula.test(pattern, formula: formula)
      tested.formula = results
      tested.miss = results.firstIndex { !$0.passes }.map {
        .result(formula.examples[$0], value: results[$0].value)
      }
    case .regex(let regex):
      switch await regexPreview.test(pattern, regex: regex) {
      case .tested(let results):
        tested.regex = results
        tested.miss =
          results.shouldMatch.first { !$0.passes }.map { .unmatched($0.sample) }
          ?? results.shouldNotMatch.first { !$0.passes }.map { .matched($0.sample) }
      case .unfinished: tested.miss = .unfinished
      case .unsafe: tested.miss = .unsafe
      case .unavailable: tested.miss = .untested
      }
    }

    return tested
  }

  /// What to look at next, on the first example the pattern got wrong.
  private func words(for miss: PatternMiss) -> String {
    switch miss {
    case .matched(let sample):
      return String(
        localized: "\(Self.code(sample)) got in, and it should stay out.",
        table: "ActivitiesCharts",
        comment: "The learner's pattern let through a text it has to keep out")
    case .unmatched(let sample):
      return String(
        localized: "\(Self.code(sample)) stayed out, and it should get in.",
        table: "ActivitiesCharts",
        comment: "The learner's pattern kept out a text it has to let through")
    case .result(let example, let value):
      let inputs = example.inputs
        .map { Self.code("\($0.name) = \(ActivityNumberFormat.format($0.value))") }
        .joined(separator: ", ")
      let expected = ActivityNumberFormat.format(example.output)
      let given = value.map { ActivityNumberFormat.format($0) } ?? "—"
      return String(
        localized: "With \(inputs) it should give \(expected). Yours gives \(given).",
        table: "ActivitiesCharts",
        comment: "The first example the learner's formula got wrong, like: With p = 2 it should…")
    case .unfinished, .reading(.unfinished), .reading(.readable):
      return String(
        localized: "It stops halfway. Finish it, then test it again.", table: "ActivitiesCharts",
        comment: "The learner's pattern or formula isn't complete")
    case .untested:
      return String(
        localized: "Something went wrong. Please try again.", table: "ActivitiesCharts")
    case .unsafe:
      return String(localized: "Don’t repeat a repeating group", table: "ActivitiesCharts")
    case .reading(.openBracket):
      return String(
        localized: "Close the bracket, then test it again.", table: "ActivitiesCharts",
        comment: "The learner's formula has a bracket that was never closed")
    case .reading(.unknownName(let name)):
      let names = (fields.formula?.names ?? []).formatted(.list(type: .and).locale(.appLanguage))
      return String(
        localized: "There’s no \(name) in this task. Use \(names).", table: "ActivitiesCharts",
        comment:
          "Under a formula field. {name} is a letter or cell the learner typed that the task doesn't have, like x; {names} lists the ones it has, like p, or A1 and B1."
      )
    case .reading(.unreadable(let readUpTo)):
      let units = readUpTo.utf16
      let start =
        units.count > 12
        ? "…\(String(decoding: units.suffix(12), as: UTF16.self))" : readUpTo
      return start.isEmpty
        ? String(localized: "Can’t read this formula.", table: "ActivitiesCharts")
        : String(
          localized: "Can’t read what comes after “\(start)”.", table: "ActivitiesCharts",
          comment:
            "Under a formula field. {start} is the start of the learner's formula, up to the part that can't be read."
        )
    }
  }

  private static func code(_ text: String) -> String {
    "`\(text.replacingOccurrences(of: "`", with: "'"))`"
  }

  private var field: some View {
    LabeledTextField(
      text: $pattern, selection: $selection,
      prompt: Text(verbatim: fields.formula?.placeholder ?? "")
    ) {
      fields.isRegex
        ? Text("Your pattern", tableName: "ActivitiesCharts")
        : Text("Your formula", tableName: "ActivitiesCharts")
    }
    .accessibilityHint(textAlternative)
    .textInputAutocapitalization(.never)
    .autocorrectionDisabled()
    .keyboardType(.asciiCapable)
    .submitLabel(.go)
    .onSubmit(startTest)
    .disabled(context.phase.isChecked)
    .focused($isFocused)
    // SwiftUI gives an empty field a shorter intrinsic line at large text sizes.
    .frame(minHeight: fields.isRegex ? regexLineHeight : nil)
    .typeStyle(.code)
    .fieldBorder(isFocused: isFocused)
  }

  private var textAlternative: Text {
    guard let formula = fields.formula else {
      return Text(
        "A text box for a regular expression, tested against examples that should and shouldn’t match.",
        tableName: "ActivitiesCharts")
    }

    return formula.isSpreadsheet
      ? Text(
        "A text box for a spreadsheet formula, tested against example cells.",
        tableName: "ActivitiesCharts")
      : Text(
        "A text box for a formula, tested against examples.", tableName: "ActivitiesCharts")
  }

  /// The symbols this pattern takes: the rest of a palette would only be more to read.
  private var snippetList: [SnippetKey] {
    palette.filter { fields.solution.contains($0.before) }
  }

  private var palette: [SnippetKey] {
    if let formula = fields.formula {
      return formula.names.map { SnippetKey(label: $0, before: $0, name: $0) } + [
        // "Plus sign", not "Plus": that's the subscription's name.
        SnippetKey(
          label: "+", before: "+",
          name: String(
            localized: "Plus sign", table: "ActivitiesCharts")),
        SnippetKey(
          label: "−", before: "-",
          name: String(
            localized: "Minus", table: "ActivitiesCharts")),
        SnippetKey(
          label: "×", before: "*",
          name: String(
            localized: "Times", table: "ActivitiesCharts")),
        SnippetKey(
          label: "÷", before: "/",
          name: String(
            localized: "Divided by", table: "ActivitiesCharts")),
        SnippetKey(
          label: "^", before: "^",
          name: String(
            localized: "To the power of", table: "ActivitiesCharts")
        ),
        SnippetKey(
          label: "( )", before: "(", after: ")",
          name: String(
            localized: "Parentheses", table: "ActivitiesCharts")),
      ]
    }

    return [
      SnippetKey(
        label: "^", before: "^",
        name: String(
          localized: "Start of the text", table: "ActivitiesCharts")),
      SnippetKey(
        label: "$", before: "$",
        name: String(
          localized: "End of the text", table: "ActivitiesCharts")),
      SnippetKey(
        label: "\\d", before: "\\d",
        name: String(
          localized: "Any digit", table: "ActivitiesCharts")),
      SnippetKey(
        label: "\\w", before: "\\w",
        name: String(
          localized: "Any letter, digit or underscore", table: "ActivitiesCharts")),
      SnippetKey(
        label: "\\s", before: "\\s",
        name: String(
          localized: "Any space", table: "ActivitiesCharts")),
      SnippetKey(
        label: ".", before: ".",
        name: String(
          localized: "Any character", table: "ActivitiesCharts")),
      SnippetKey(
        label: "[ ]", before: "[", after: "]",
        name: String(
          localized: "One of these characters", table: "ActivitiesCharts")),
      SnippetKey(
        label: "{ }", before: "{", after: "}",
        name: String(
          localized: "Repeat a number of times", table: "ActivitiesCharts")),
      SnippetKey(
        label: "( )", before: "(", after: ")",
        name: String(
          localized: "Group", table: "ActivitiesCharts",
          comment:
            "[noun] A noun on a palette of pattern parts: a group of characters.")
      ),
      SnippetKey(
        label: "?", before: "?",
        name: String(
          localized: "Optional", table: "ActivitiesCharts",
          comment: "[regex-quantifier] The regex ? button")),
      SnippetKey(
        label: "+", before: "+",
        name: String(
          localized: "One or more", table: "ActivitiesCharts")),
      SnippetKey(
        label: "*", before: "*",
        name: String(
          localized: "Zero or more", table: "ActivitiesCharts")),
      SnippetKey(
        label: "|", before: "|",
        name: String(localized: "Or", table: "ActivitiesCharts")),
    ]
  }

  @ViewBuilder
  private var examples: some View {
    switch fields {
    case .regex(let regex):
      AccessibilityStack(alignment: .top, spacing: 12, stackedSpacing: 16) {
        sampleList(
          Text(
            "These get in", tableName: "ActivitiesCharts",
            comment: "Over the texts a pattern has to let through."),
          samples: regex.shouldMatch, results: shown?.regex?.shouldMatch, shouldMatch: true)
        sampleList(
          Text(
            "These stay out", tableName: "ActivitiesCharts",
            comment: "Over the texts a pattern has to keep out."),
          samples: regex.shouldNotMatch, results: shown?.regex?.shouldNotMatch, shouldMatch: false)
      }
    case .formula(let formula):
      formulaExamples(formula, results: shown?.formula)
    }
  }

  /// Texts that go in, or stay out, each showing what the pattern did with it once it's tested.
  private func sampleList(
    _ title: Text, samples: [String], results: [PatternSampleResult]?, shouldMatch: Bool
  ) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      title.typeStyle(.note)
        .foregroundStyle(.mutedForeground)

      ForEach(Array(samples.enumerated()), id: \.offset) { index, sample in
        sampleRow(sample, result: results?[index], shouldMatch: shouldMatch)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(title)
  }

  private func sampleRow(_ sample: String, result: PatternSampleResult?, shouldMatch: Bool)
    -> some View
  {
    HStack(spacing: 8) {
      highlighted(sample, match: result?.match, shouldMatch: shouldMatch)
        .typeStyle(.body.monospaced())
        .frame(maxWidth: .infinity, alignment: .leading)

      // The mark's room is there from the start, so a test moves nothing.
      Image(systemName: result?.passes == false ? "xmark" : "checkmark")
        .typeStyle(.body.weight(.semibold))
        .foregroundStyle(result?.passes == false ? Color.destructiveText : .successText)
        .opacity(result == nil ? 0 : 1)
        .accessibilityHidden(true)
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 6)
    .frame(minHeight: 36)
    .background(.boxBackground, in: .rect(cornerRadius: Radius.xl, style: .continuous))
    .answerSurface(
      result.map { $0.passes ? .right : .wrong } ?? .idle, cornerRadius: Radius.xl
    )
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: sample))
    .accessibilityValue(
      result.map {
        $0.match == nil
          ? Text("doesn’t match", tableName: "ActivitiesCharts")
          : Text("matches", tableName: "ActivitiesCharts")
      } ?? Text(verbatim: ""))
  }

  private func highlighted(_ sample: String, match: Range<Int>?, shouldMatch: Bool) -> Text {
    let units = Array(sample.utf16)

    guard let match, !match.isEmpty, match.upperBound <= units.count else {
      return Text(verbatim: sample)
    }

    let part = { (range: Range<Int>) in
      String(utf16CodeUnits: Array(units[range]), count: range.count)
    }
    var found = AttributedString(part(match))
    found.foregroundColor = shouldMatch ? .successText : .destructiveText
    found.backgroundColor = (shouldMatch ? Color.success : .destructive).opacity(0.1)

    return Text(
      AttributedString(part(0..<match.lowerBound)) + found
        + AttributedString(part(match.upperBound..<units.count)))
  }

  /// Main's `FormulaExamples`: a table in a box, a failing example's row tinted.
  private func formulaExamples(
    _ formula: PatternTesterFields.Formula, results: [PatternFormula.Result]?
  ) -> some View {
    Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        ForEach(formula.names, id: \.self) { name in
          formulaCell(Text(verbatim: name).monospaced(), alignment: .leading, vertical: 8)
        }
        formulaCell(
          Text(
            "Should give", tableName: "ActivitiesCharts"), alignment: .trailing,
          vertical: 8)
        formulaCell(
          Text(
            "Your result", tableName: "ActivitiesCharts"), alignment: .trailing, vertical: 8)
      }
      .typeStyle(.meta.weight(.medium))
      .foregroundStyle(.mutedForeground)
      .background(Color.muted.opacity(0.6), in: .rect)

      ForEach(Array(formula.examples.enumerated()), id: \.offset) { index, example in
        let result = results?[index]

        RowDivider()

        GridRow {
          ForEach(example.inputs, id: \.name) { input in
            formulaCell(
              Text(verbatim: ActivityNumberFormat.format(input.value)), alignment: .leading)
          }
          formulaCell(
            Text(verbatim: ActivityNumberFormat.format(example.output)).fontWeight(.medium),
            alignment: .trailing)
          HStack(spacing: 6) {
            if let result {
              Text(verbatim: result.value.map { ActivityNumberFormat.format($0) } ?? "—")

              Image(systemName: result.passes ? "checkmark" : "xmark")
                .foregroundStyle(result.passes ? Color.successText : .destructiveText)
                .accessibilityLabel(
                  result.passes
                    ? Text(
                      "matches", tableName: "ActivitiesCharts")
                    : Text(
                      "doesn’t match", tableName: "ActivitiesCharts"))
            }
          }
          .padding(.horizontal, 12)
          .padding(.vertical, 10)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
        }
        .typeStyle(.body)
        .monospacedDigit()
        .background(result?.passes == false ? Color.destructive.opacity(0.1) : .clear, in: .rect)
      }
    }
    .activityBox()
    .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Examples for your formula", tableName: "ActivitiesCharts"))
  }

  private func formulaCell(_ text: Text, alignment: Alignment, vertical: CGFloat = 10)
    -> some View
  {
    text
      .padding(.horizontal, 12)
      .padding(.vertical, vertical)
      // As tall as its row, so the row's tint has no gaps.
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: alignment)
  }
}

extension PatternTesterFields {
  var isRegex: Bool {
    if case .regex = self { true } else { false }
  }

  var formula: Formula? {
    if case .formula(let formula) = self { formula } else { nil }
  }

  /// Main's hint: the mistake in bold, then what to try, on one line.
  func hintLine(_ hint: PatternTesterFields.Hint) -> RichInline {
    var mistake = LessonRichText.typeset(hint.mistake, literalNumbers: isRegex)

    for run in mistake.text.runs {
      var intent = run.inlinePresentationIntent ?? []
      intent.insert(.stronglyEmphasized)
      mistake.text[run.range].inlinePresentationIntent = intent
    }

    return mistake + RichInline(text: AttributedString(": "))
      + LessonRichText.typeset(hint.hint, literalNumbers: isRegex)
  }
}

private struct PatternHintList: View {
  let fields: PatternTesterFields
  let hints: [PatternTesterFields.Hint]

  var body: some View {
    if !hints.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        ForEach(hints, id: \.self) { hint in
          ActivityHintRow {
            RichInlineText(fields.hintLine(hint))
          }
        }
      }
    }
  }
}

/// Main's `PatternTesterExplain`, after a miss: every hint, and an answer that works.
struct PatternTesterExplain: View {
  let fields: PatternTesterFields

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      PatternHintList(fields: fields, hints: fields.hints)

      VStack(alignment: .leading, spacing: 4) {
        (fields.isRegex
          ? Text(
            "A pattern that works", tableName: "ActivitiesCharts")
          : Text(
            "A formula that works", tableName: "ActivitiesCharts"))
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(.mutedForeground)

        ProgramOutputText(text: fields.formula?.shownSolution ?? "/\(fields.solution)/")
          .padding(.horizontal, 12)
          .padding(.vertical, 10)
          .activityBox()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
