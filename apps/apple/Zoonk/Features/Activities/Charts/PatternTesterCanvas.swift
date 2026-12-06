import SwiftUI

/// Examples are tested as the learner types, the same way grading tests them.
struct PatternTesterCanvas: View {
  private static let shownStart = 12

  let context: ActivityCanvasContext
  let fields: PatternTesterFields

  @ActivityState private var pattern: String
  @State private var selection: TextSelection?
  @FocusState private var isFocused: Bool
  @ActivityState("hintsShown") private var hintsShown = 0
  @State private var regexOutcome: PatternRegexPreview.Outcome?
  @State private var regexPreview = PatternRegexPreview()
  @ScaledMetric(relativeTo: .callout) private var regexLineHeight = 23.0

  init(context: ActivityCanvasContext, fields: PatternTesterFields) {
    self.context = context
    self.fields = fields

    let answered = context.answer.flatMap { try? $0.decode(as: PatternTesterAnswer.self) }?.pattern
    _pattern = ActivityState(
      wrappedValue: context.phase == .explore ? fields.solution : answered ?? "", "pattern")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  private var isRegex: Bool {
    if case .regex = fields { return true }
    return false
  }

  /// A formula of only spaces is empty; a regex of spaces is a pattern, as on web.
  private var isEmpty: Bool {
    pattern.trimmingCharacters(in: ActivityExpression.whitespace).isEmpty
  }

  private var formula: PatternTesterFields.Formula? {
    if case .formula(let formula) = fields { return formula }
    return nil
  }

  var body: some View {
    let reading = formula.map { PatternFormula.readFormula(pattern, names: $0.names) }
    let results =
      reading == .readable ? formula.map { PatternFormula.test(pattern, formula: $0) } : nil
    let status = reading.map { isEmpty ? .empty : formulaFeedback($0, results: results) }
    let regexResults = pattern.isEmpty ? nil : regexOutcome?.results
    let regexSummary = regexResults.map {
      let all = $0.shouldMatch + $0.shouldNotMatch
      return Feedback.passing(all.filter(\.passes).count, of: all.count).line
    }

    ChartsCanvas {
      if context.phase != .explore {
        LessonRichText(fields.task, literalNumbers: isRegex)
          .typeStyle(.reading.weight(.medium))
      }

      VStack(alignment: .leading, spacing: 8) {
        field

        CodeSnippetBar(
          snippets: snippetList,
          label: Text(
            "Symbols", tableName: "ActivitiesCharts", comment: "The row of symbol buttons"),
          isEnabled: !isChecked
        ) { snippet in
          snippet.insert(into: &pattern, selection: &selection)
          change(pattern)
        }
      }

      VStack(alignment: .leading, spacing: 8) {
        if let formula, let status {
          statusLine(status, formula: formula)
        }

        examples(formulaResults: results, regexResults: regexResults)
      }

      // Checked, the hints shown stay and the button stays, dimmed; every hint and a working
      // answer are in Explain after a miss.
      if context.phase != .explore {
        hints
      }
    }.announcesStatus(status?.line ?? regexSummary)
      .task(id: pattern) {
        guard case .regex(let regex) = fields else {
          return
        }

        let outcome = pattern.isEmpty ? nil : await regexPreview.test(pattern, regex: regex)

        if !Task.isCancelled {
          regexOutcome = outcome
        }
      }
      .onDisappear {
        regexPreview.close()
      }
  }

  private var field: some View {
    HStack(spacing: 2) {
      if isRegex {
        Text(verbatim: "/").foregroundStyle(.mutedForeground)
      }

      // Main names its field only to VoiceOver; a SwiftUI field would show its label as a prompt.
      TextField(
        text: Binding(get: { pattern }, set: change), selection: $selection,
        prompt: Text(verbatim: formula?.placeholder ?? "").fieldPrompt()
      ) {
        EmptyView()
      }
      .accessibilityLabel(
        isRegex
          ? Text("Your pattern", tableName: "ActivitiesCharts", comment: "Label of a regex field")
          : Text("Your formula", tableName: "ActivitiesCharts", comment: "Label of a formula field")
      )
      .accessibilityHint(textAlternative)
      .textInputAutocapitalization(.never)
      .autocorrectionDisabled()
      .keyboardType(.asciiCapable)
      .disabled(isChecked)
      .focused($isFocused)
      // SwiftUI gives an empty field a shorter intrinsic line at large text sizes.
      .frame(minHeight: isRegex ? regexLineHeight : nil)

      if isRegex {
        Text(verbatim: "/").foregroundStyle(.mutedForeground)
      }
    }
    .typeStyle(.code)
    .fieldBorder(isFocused: isFocused)
  }

  private var textAlternative: Text {
    guard let formula else {
      return Text(
        "A text box for a regular expression, tested live against examples that should and shouldn't match.",
        tableName: "ActivitiesCharts")
    }

    return formula.isSpreadsheet
      ? Text(
        "A text box for a spreadsheet formula, tested live against example cells.",
        tableName: "ActivitiesCharts")
      : Text(
        "A text box for a formula, tested live against examples.", tableName: "ActivitiesCharts")
  }

  private var snippetList: [SnippetKey] {
    if let formula {
      return formula.names.map { SnippetKey(label: $0, before: $0, name: $0) } + [
        // "Plus sign", not "Plus": that's the subscription's name.
        SnippetKey(
          label: "+", before: "+",
          name: String(
            localized: "Plus sign", table: "ActivitiesCharts", comment: "The + symbol button")),
        SnippetKey(
          label: "−", before: "-",
          name: String(
            localized: "Minus", table: "ActivitiesCharts", comment: "The − symbol button")),
        SnippetKey(
          label: "×", before: "*",
          name: String(
            localized: "Times", table: "ActivitiesCharts", comment: "The × symbol button")),
        SnippetKey(
          label: "÷", before: "/",
          name: String(
            localized: "Divided by", table: "ActivitiesCharts", comment: "The ÷ symbol button")),
        SnippetKey(
          label: "^", before: "^",
          name: String(
            localized: "To the power of", table: "ActivitiesCharts", comment: "The ^ symbol button")
        ),
        SnippetKey(
          label: "( )", before: "(", after: ")",
          name: String(
            localized: "Parentheses", table: "ActivitiesCharts", comment: "The ( ) symbol button")),
      ]
    }

    return [
      SnippetKey(
        label: "^", before: "^",
        name: String(
          localized: "Start of the text", table: "ActivitiesCharts", comment: "The regex ^ button")),
      SnippetKey(
        label: "$", before: "$",
        name: String(
          localized: "End of the text", table: "ActivitiesCharts", comment: "The regex $ button")),
      SnippetKey(
        label: "\\d", before: "\\d",
        name: String(
          localized: "Any digit", table: "ActivitiesCharts", comment: "The regex \\d button")),
      SnippetKey(
        label: "\\w", before: "\\w",
        name: String(
          localized: "Any letter, digit or underscore", table: "ActivitiesCharts",
          comment: "The regex \\w button")),
      SnippetKey(
        label: "\\s", before: "\\s",
        name: String(
          localized: "Any space", table: "ActivitiesCharts", comment: "The regex \\s button")),
      SnippetKey(
        label: ".", before: ".",
        name: String(
          localized: "Any character", table: "ActivitiesCharts", comment: "The regex . button")),
      SnippetKey(
        label: "[ ]", before: "[", after: "]",
        name: String(
          localized: "One of these characters", table: "ActivitiesCharts",
          comment: "The regex [ ] button")),
      SnippetKey(
        label: "{ }", before: "{", after: "}",
        name: String(
          localized: "Repeat a number of times", table: "ActivitiesCharts",
          comment: "The regex { } button")),
      SnippetKey(
        label: "( )", before: "(", after: ")",
        name: String(
          localized: "Group", table: "ActivitiesCharts", comment: "[button] The regex ( ) button")
      ),
      SnippetKey(
        label: "?", before: "?",
        name: String(
          localized: "Optional", table: "ActivitiesCharts",
          comment: "[regex-quantifier] The regex ? button")),
      SnippetKey(
        label: "+", before: "+",
        name: String(
          localized: "One or more", table: "ActivitiesCharts", comment: "The regex + button")),
      SnippetKey(
        label: "*", before: "*",
        name: String(
          localized: "Zero or more", table: "ActivitiesCharts", comment: "The regex * button")),
      SnippetKey(
        label: "|", before: "|",
        name: String(localized: "Or", table: "ActivitiesCharts", comment: "The regex | button")),
    ]
  }

  @ViewBuilder
  private func examples(
    formulaResults: [PatternFormula.Result]?, regexResults: PatternRegex.Results?
  ) -> some View {
    switch fields {
    case .regex(let regex):
      VStack(alignment: .leading, spacing: 20) {
        sampleList(
          Text(
            "Should match", tableName: "ActivitiesCharts", comment: "Examples a regex should match"),
          samples: regex.shouldMatch, results: regexResults?.shouldMatch, shouldMatch: true,
          problem: regexProblem)
        sampleList(
          Text(
            "Should not match", tableName: "ActivitiesCharts",
            comment: "Examples a regex should not match"),
          samples: regex.shouldNotMatch, results: regexResults?.shouldNotMatch, shouldMatch: false)
      }
    case .formula(let formula):
      formulaExamples(formula, results: formulaResults)
    }
  }

  private func sampleList(
    _ title: Text, samples: [String], results: [PatternSampleResult]?, shouldMatch: Bool,
    problem: RegexProblem? = nil
  ) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        title.typeStyle(.body.weight(.medium))
          .fixedSize(horizontal: false, vertical: true)
          .layoutPriority(1)

        sampleListNote(
          passing: results?.filter(\.passes).count, total: samples.count, problem: problem,
          canShowProblem: shouldMatch
        )
        .frame(maxWidth: .infinity, alignment: .trailing)
      }

      VStack(alignment: .leading, spacing: 8) {
        ForEach(Array(samples.enumerated()), id: \.offset) { index, sample in
          sampleRow(sample, result: results?[index], shouldMatch: shouldMatch)
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(title)
  }

  private enum RegexProblem: CaseIterable {
    case unfinished
    case unsafe

    var message: String {
      switch self {
      case .unfinished: String(localized: "Finish the pattern", table: "ActivitiesCharts")
      case .unsafe: String(localized: "Don't repeat a repeating group", table: "ActivitiesCharts")
      }
    }
  }

  private var regexProblem: RegexProblem? {
    guard !pattern.isEmpty else { return nil }

    switch regexOutcome {
    case .unfinished: return .unfinished
    case .unsafe: return .unsafe
    default: return nil
    }
  }

  private func sampleListNote(
    passing: Int?, total: Int, problem: RegexProblem?, canShowProblem: Bool
  ) -> some View {
    let allPass = (passing ?? total) == total
    let showsCount = passing != nil && problem == nil
    let count = Text("\(passing ?? total) of \(total) pass", tableName: "ActivitiesCharts")

    // Keep the heading and samples in place when a note wraps at larger text sizes.
    return ZStack(alignment: Alignment(horizontal: .trailing, vertical: .firstTextBaseline)) {
      count
        .typeStyle(.meta.weight(allPass ? .regular : .medium))
        .monospacedDigit()
        .foregroundStyle(allPass ? Color.mutedForeground : .destructiveText)
        .opacity(showsCount ? 1 : 0)

      if canShowProblem {
        ForEach(RegexProblem.allCases, id: \.self) { candidate in
          Text(verbatim: candidate.message)
            .typeStyle(.meta.weight(candidate == .unsafe ? .medium : .regular))
            .foregroundStyle(candidate == .unsafe ? Color.destructiveText : .mutedForeground)
            .opacity(candidate == problem ? 1 : 0)
        }
      }
    }
    .multilineTextAlignment(.trailing)
    .fixedSize(horizontal: false, vertical: true)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(problem.map { Text(verbatim: $0.message) } ?? count)
    .accessibilityHidden(!showsCount && problem == nil)
    .announcesStatus(problem?.message)
  }

  /// Main's `SampleRow`: once tested, a passing row takes the right answer's ring and tint and a
  /// failing one the wrong answer's, which also says why.
  @ViewBuilder
  private func sampleRow(_ sample: String, result: PatternSampleResult?, shouldMatch: Bool)
    -> some View
  {
    let row = HStack(spacing: 8) {
      highlighted(sample, match: result?.match, shouldMatch: shouldMatch)
        .typeStyle(.body.monospaced())
        .frame(maxWidth: .infinity, alignment: .leading)

      if let result {
        if !result.passes {
          status(result.passes, shouldMatch: shouldMatch)
            .typeStyle(.meta.weight(.medium))
            .foregroundStyle(.destructiveText)
        }

        Image(systemName: result.passes ? "checkmark" : "xmark")
          .typeStyle(.body.weight(.semibold))
          .foregroundStyle(result.passes ? Color.successText : .destructiveText)
          .accessibilityHidden(true)
      }
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .frame(minHeight: 44)

    if let result {
      row
        .answerSurface(result.passes ? .right : .wrong, cornerRadius: Radius.xl)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: sample))
        .accessibilityValue(status(result.passes, shouldMatch: shouldMatch))
    } else {
      row.activityBox()
    }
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

  private func status(_ passes: Bool, shouldMatch: Bool) -> Text {
    passes
      ? (shouldMatch
        ? Text(
          "matches", tableName: "ActivitiesCharts",
          comment: "A sample the regex matches, as it should")
        : Text(
          "doesn't match", tableName: "ActivitiesCharts",
          comment: "A sample the regex doesn't match, as it should"))
      : (shouldMatch
        ? Text(
          "no match", tableName: "ActivitiesCharts",
          comment: "A sample the regex should match but doesn't")
        : Text(
          "matched", tableName: "ActivitiesCharts",
          comment: "A sample the regex shouldn't match but does"))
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
            "Should give", tableName: "ActivitiesCharts",
            comment: "Column of a formula example's expected output"), alignment: .trailing,
          vertical: 8)
        formulaCell(
          Text(
            "Your result", tableName: "ActivitiesCharts",
            comment: "Column of the learner's formula result"), alignment: .trailing, vertical: 8)
      }
      .typeStyle(.meta.weight(.medium))
      .foregroundStyle(.mutedForeground)
      .background(Color.muted.opacity(0.6), in: .rect)

      ForEach(Array(formula.examples.enumerated()), id: \.offset) { index, example in
        let result = results?[index]

        Divider()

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
                      "matches", tableName: "ActivitiesCharts",
                      comment: "A sample the regex matches, as it should")
                    : Text(
                      "doesn't match", tableName: "ActivitiesCharts",
                      comment: "A sample the regex doesn't match, as it should"))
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
        "Examples for your formula", tableName: "ActivitiesCharts",
        comment: "The table of formula examples"))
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

  /// Main's `PatternHints`: one more at each tap.
  @ViewBuilder
  private var hints: some View {
    PatternHintList(fields: fields, hints: Array(fields.hints.prefix(hintsShown)))

    if hintsShown < fields.hints.count {
      Button {
        let hint = fields.hints[hintsShown]
        hintsShown += 1
        announcePolitely(hintLine(hint).said)
      } label: {
        Label {
          hintsShown == 0
            ? Text("Show a hint", tableName: "ActivitiesCharts", comment: "Reveals the first hint")
            : Text(
              "Show another hint", tableName: "ActivitiesCharts", comment: "Reveals one more hint")
        } icon: {
          Image(systemName: "lightbulb")
        }
      }
      .buttonStyle(.outline)
      .controlSize(.large)
      .disabled(isChecked)
      .opacity(isChecked ? 0.6 : 1)
      .accessibilityHidden(isChecked)
    }
  }

  private func hintLine(_ hint: PatternTesterFields.Hint) -> RichInline {
    fields.hintLine(hint)
  }

  private struct Feedback {
    var line: String
    var color: Color = .mutedForeground

    static func passing(_ passing: Int, of total: Int) -> Feedback {
      let line = String(
        localized: "\(passing) of \(total) examples pass.", table: "ActivitiesCharts",
        locale: .appLanguage)

      return Feedback(
        line: line, color: passing == total ? .successText : .mutedForeground)
    }

    static var empty: Feedback {
      Feedback(line: String(localized: "Results show as you type.", table: "ActivitiesCharts"))
    }
  }

  private func statusCandidates(_ formula: PatternTesterFields.Formula) -> [Feedback] {
    let total = formula.examples.count

    return [
      .empty,
      formulaFeedback(.openBracket),
      formulaFeedback(.unfinished),
      .passing(total, of: total),
      formulaFeedback(.unknownName(formula.names.last ?? "x")),
      formulaFeedback(.unreadable(readUpTo: String(repeating: "x", count: Self.shownStart + 1))),
    ]
  }

  private func statusLine(_ status: Feedback, formula: PatternTesterFields.Formula) -> some View {
    ZStack(alignment: .topLeading) {
      ForEach(statusCandidates(formula).map(\.line), id: \.self) { line in
        Text(verbatim: line)
          .fixedSize(horizontal: false, vertical: true)
          .hidden()
          .accessibilityHidden(true)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .overlay(alignment: .topLeading) {
      Text(verbatim: status.line)
        .foregroundStyle(status.color)
    }
    .typeStyle(.body)
  }

  private func formulaFeedback(
    _ reading: PatternFormula.Reading, results: [PatternFormula.Result]? = nil
  ) -> Feedback {
    switch reading {
    case .openBracket:
      return Feedback(
        line: String(localized: "Close the bracket to see your results.", table: "ActivitiesCharts")
      )
    case .unfinished:
      return Feedback(
        line: String(
          localized: "Finish the formula to see your results.", table: "ActivitiesCharts"))
    case .unknownName(let name):
      let names = (formula?.names ?? []).formatted(.list(type: .and).locale(.appLanguage))
      return Feedback(
        line: String(
          localized: "There's no \(name) in this task. Use \(names).", table: "ActivitiesCharts",
          comment:
            "Under a formula field. {name} is a letter or cell the learner typed that the task doesn't have, like x; {names} lists the ones it has, like p, or A1 and B1."
        ),
        color: .destructiveText)
    case .unreadable(let readUpTo):
      let suffix = String(decoding: readUpTo.utf16.suffix(Self.shownStart), as: UTF16.self)
      let start = readUpTo.utf16.count > Self.shownStart ? "…\(suffix)" : readUpTo
      let line =
        start.isEmpty
        ? String(localized: "Can't read this formula.", table: "ActivitiesCharts")
        : String(
          localized: "Can't read what comes after “\(start)”.", table: "ActivitiesCharts",
          comment:
            "Under a formula field. {start} is the start of the learner's formula, up to the part that can't be read."
        )
      return Feedback(line: line, color: .destructiveText)
    case .readable:
      let rows = results ?? []
      return .passing(rows.filter(\.passes).count, of: rows.count)
    }
  }

  private func change(_ next: String) {
    pattern = next

    guard context.phase != .explore else {
      return
    }

    let trimmed = next.trimmingCharacters(in: ActivityExpression.whitespace)
    context.setAnswer(
      trimmed.isEmpty ? nil : try? ActivityAnswer(encoding: PatternTesterAnswer(pattern: next)))
  }
}

extension PatternTesterFields {
  /// Main's hint: the mistake in bold, then what to try, on one line.
  func hintLine(_ hint: PatternTesterFields.Hint) -> RichInline {
    let isRegex = if case .regex = self { true } else { false }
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

/// Hints, each its mistake in bold, then what to try.
private struct PatternHintList: View {
  let fields: PatternTesterFields
  let hints: [PatternTesterFields.Hint]

  var body: some View {
    if !hints.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        ForEach(hints, id: \.self) { hint in
          Label {
            RichInlineText(fields.hintLine(hint))
              .typeStyle(.body)
          } icon: {
            Image(systemName: "lightbulb")
              .foregroundStyle(.vizHighlight)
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
    let isRegex = if case .regex = fields { true } else { false }
    let formula: PatternTesterFields.Formula? =
      if case .formula(let formula) = fields { formula } else { nil }

    VStack(alignment: .leading, spacing: 16) {
      PatternHintList(fields: fields, hints: fields.hints)

      VStack(alignment: .leading, spacing: 4) {
        (isRegex
          ? Text(
            "A pattern that works", tableName: "ActivitiesCharts",
            comment: "Above a working regex after the check")
          : Text(
            "A formula that works", tableName: "ActivitiesCharts",
            comment: "Above a working formula after the check"))
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(.mutedForeground)

        Text(verbatim: formula?.shownSolution ?? "/\(fields.solution)/")
          .typeStyle(.code)
          .textSelection(.enabled)
          .padding(.horizontal, 12)
          .padding(.vertical, 10)
          .frame(maxWidth: .infinity, alignment: .leading)
          .activityBox()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
