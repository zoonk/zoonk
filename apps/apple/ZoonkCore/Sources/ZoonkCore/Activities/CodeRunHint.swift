import Foundation

/// Main's `runHint`: what a finished run on the activity's input got wrong, from rules every
/// client checks the same way. Values are cut and quoted for the hint's inline code.
public enum CodeRunHint: Equatable, Sendable {
  case authored(String)
  case inputNotRead
  case inputPartlyRead(read: Int, count: Int)
  case missing(line: Int, expected: String)
  case missingBlank(line: Int)
  case extra(line: Int, actual: String)
  case extraBlank(line: Int)
  case blank(line: Int, expected: String)
  case shouldBeBlank(line: Int, actual: String)
  case decimal(line: Int, actual: String, expected: String)
  case numberFormat(line: Int, actual: String, expected: String)
  case spacing(line: Int, actual: String, expected: String)
  case letterCase(line: Int, actual: String, expected: String)
  case differs(line: Int, actual: String, expected: String)

  /// `readLines` counts the whole input lines the run read; nil when the runtime can't count them.
  public static func of(
    expected: String, output: String, input: [String], readLines: Int?,
    mistakes: [(output: String, feedback: String)] = []
  ) -> Self? {
    guard !ProgramOutput.same(output, expected) else { return nil }

    if let mistake = mistakes.first(where: { ProgramOutput.same($0.output, output) }) {
      return .authored(mistake.feedback)
    }

    if !input.isEmpty, let readLines {
      if readLines == 0 { return .inputNotRead }
      if readLines < input.count { return .inputPartlyRead(read: readLines, count: input.count) }
    }

    let printed = ProgramOutput.lines(output)
    let wanted = ProgramOutput.lines(expected)
    guard
      let index = (0..<max(printed.count, wanted.count)).first(where: { index in
        guard let actual = row(printed, index), let target = row(wanted, index) else { return true }
        return !actual.isSameProgram(as: target)
      })
    else { return nil }

    let line = index + 1
    guard let actual = row(printed, index) else {
      return wanted[index].isEmpty
        ? .missingBlank(line: line) : .missing(line: line, expected: shown(wanted[index]))
    }
    guard let target = row(wanted, index) else {
      return actual.isEmpty ? .extraBlank(line: line) : .extra(line: line, actual: shown(actual))
    }
    if actual.isEmpty { return .blank(line: line, expected: shown(target)) }
    if target.isEmpty { return .shouldBeBlank(line: line, actual: shown(actual)) }

    let (printedValue, expectedValue) = (shown(actual), shown(target))
    if let printedNumber = number(actual), printedNumber == number(target) {
      return actual.contains(".") && !target.contains(".")
        ? .decimal(line: line, actual: printedValue, expected: expectedValue)
        : .numberFormat(line: line, actual: printedValue, expected: expectedValue)
    }
    if withoutSpace(actual).isSameProgram(as: withoutSpace(target)) {
      return .spacing(line: line, actual: printedValue, expected: expectedValue)
    }
    if lowercased(actual).isSameProgram(as: lowercased(target)) {
      return .letterCase(line: line, actual: printedValue, expected: expectedValue)
    }
    return .differs(line: line, actual: printedValue, expected: expectedValue)
  }

  private static func row(_ lines: [String], _ index: Int) -> String? {
    lines.indices.contains(index) ? lines[index] : nil
  }

  /// A plain number, as `^-?\d+(\.\d+)?$` reads one, written one way for each value so any length
  /// compares exactly: no leading zeros, no trailing fraction zeros, and `-0` is `0`.
  private static func number(_ text: String) -> String? {
    guard let match = text.wholeMatch(of: /(-?)([0-9]+)(?:\.([0-9]+))?/) else { return nil }
    let whole = String(match.2).replacing(/^0+/, with: "")
    let fraction = String(match.3 ?? "").replacing(/0+$/, with: "")
    let value = (whole.isEmpty ? "0" : whole) + (fraction.isEmpty ? "" : "." + fraction)
    return match.1.isEmpty || value == "0" ? value : "-" + value
  }

  /// JavaScript's `toLowerCase()`, which lowers a whole line at once (a word-final sigma included)
  /// whatever the device's language.
  private static func lowercased(_ text: String) -> String {
    text.lowercased(with: Locale(identifier: "en_US_POSIX"))
  }

  private static func withoutSpace(_ text: String) -> String {
    String(
      String.UnicodeScalarView(
        text.unicodeScalars.filter { !ProgramOutput.javaScriptSpace.contains($0) }))
  }

  private static let longest = 60

  private static func shown(_ value: String) -> String {
    let scalars = value.unicodeScalars
    let cut =
      scalars.count > longest
      ? String(String.UnicodeScalarView(scalars.prefix(longest))) + "…" : value
    return cut.replacingOccurrences(of: "`", with: "'", options: .literal)
  }
}
