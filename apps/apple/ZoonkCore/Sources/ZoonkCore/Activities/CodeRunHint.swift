import Foundation

/// Main's `runHint`: what a finished run on the activity's input got wrong, from rules every
/// client checks the same way. Values are cut and quoted for the hint's inline code.
public enum CodeRunHint: Equatable, Sendable {
  case authored(String)
  case inputNotRead
  case inputPartlyRead(read: Int, count: Int)
  case missing(line: Int, expected: String)
  case extra(line: Int, actual: String)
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
      return .missing(line: line, expected: shown(wanted[index]))
    }
    guard let target = row(wanted, index) else { return .extra(line: line, actual: shown(actual)) }
    if actual.isEmpty { return .blank(line: line, expected: shown(target)) }
    if target.isEmpty { return .shouldBeBlank(line: line, actual: shown(actual)) }

    let (printedValue, expectedValue) = (shown(actual), shown(target))
    if let printedNumber = number(actual), let expectedNumber = number(target),
      printedNumber == expectedNumber
    {
      return actual.contains(".") && !target.contains(".")
        ? .decimal(line: line, actual: printedValue, expected: expectedValue)
        : .numberFormat(line: line, actual: printedValue, expected: expectedValue)
    }
    if withoutSpace(actual).isSameProgram(as: withoutSpace(target)) {
      return .spacing(line: line, actual: printedValue, expected: expectedValue)
    }
    if actual.lowercased().isSameProgram(as: target.lowercased()) {
      return .letterCase(line: line, actual: printedValue, expected: expectedValue)
    }
    return .differs(line: line, actual: printedValue, expected: expectedValue)
  }

  private static func row(_ lines: [String], _ index: Int) -> String? {
    lines.indices.contains(index) ? lines[index] : nil
  }

  /// A plain number, as `^-?\d+(\.\d+)?$` reads one.
  private static func number(_ text: String) -> Double? {
    guard text.wholeMatch(of: /-?[0-9]+(\.[0-9]+)?/) != nil else { return nil }
    return Double(text)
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
    return cut.replacingOccurrences(of: "`", with: "'")
  }
}
