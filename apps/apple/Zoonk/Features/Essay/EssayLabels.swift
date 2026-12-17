import Foundation

enum WritingLabels {
  /// Numbers read as main writes them in the app's language, whatever the device's region.
  private static let locale = Locale.appLanguage

  /// A number of points: exactly the scale's `decimals` when known, else to one decimal at most.
  static func points(_ value: Double, decimals: Int? = nil) -> String {
    guard let decimals else {
      return ActivityNumberFormat.format(value, digits: 1, locale: locale)
    }

    return value.formatted(.number.precision(.fractionLength(decimals)).locale(locale))
  }

  /// A fixed amount, such as a maximum or a minimum, as it is: "22", "9.5", "1.25". It never pads
  /// to a mark's decimals, so a criterion reads "14.7 of 22", never "14.7 of 22.0".
  static func partPoints(_ value: Double) -> String {
    let format = FloatingPointFormatStyle<Double>.number
      .precision(.fractionLength(0...2))
      .rounded(rule: .toNearestOrAwayFromZero)
      .locale(locale)
    return value.formatted(format)
  }

  /// A share, like "50%".
  static func share(_ value: Double) -> String {
    value.formatted(.percent.precision(.fractionLength(0)).locale(locale))
  }

  /// 0.3 × 10 is 3.0000000000000004 in floating point, which must still round to 3.
  private static let floatSlack = 1e-9

  /// A headline's ends rounded outward, the low one down and the high one up, so it never claims
  /// more than its parts. One grade isn't a range: it stays as it is, for the number format to round
  /// as it rounds the parts beside it, so 48.01 reads "48", never "48–49".
  static func roundedOutward(_ range: WritingRange, decimals: Int) -> WritingRange {
    guard abs(range.high - range.low) >= floatSlack else { return range }

    let step = pow(10, Double(decimals))

    return WritingRange(
      high: (range.high * step - floatSlack).rounded(.up) / step + 0,
      low: (range.low * step + floatSlack).rounded(.down) / step + 0)
  }

  /// A range of points with exactly the scale's `decimals` (whole points when the server sends
  /// none), one number when both ends read alike ("29.8", never "29.79–29.8"), joined by an en
  /// dash. Each end rounds to the nearest; a `headline` rounds its low end down and its high end
  /// up, so it never claims more than its parts.
  static func range(_ range: WritingRange, decimals: Int? = nil, headline: Bool = false) -> String {
    let decimals = decimals ?? 0
    let shown = headline ? roundedOutward(range, decimals: decimals) : range
    let low = points(shown.low, decimals: decimals)
    let high = points(shown.high, decimals: decimals)

    return low == high
      ? low
      : String(
        localized: "\(low)–\(high)", table: "Essay")
  }

  /// What language errors take away, to one decimal: "−0.3 to −0.6", "0.0 to −0.4" from none,
  /// one number when both ends read alike, and "0" when nothing is taken, never "−0".
  static func deduction(_ range: WritingRange) -> String {
    let low = points(range.low, decimals: 1)
    let high = points(range.high, decimals: 1)

    if isZero(high) { return points(0, decimals: 0) }
    if low == high { return "−\(high)" }

    return isZero(low)
      ? String(
        localized: "\(low) to −\(high)", table: "Essay",
        comment:
          "Points language errors take off an answer, from none to some, like '0.0 to −0.6'")
      : String(
        localized: "−\(low) to −\(high)", table: "Essay",
        comment: "Points language errors take off an answer, as a range, like '−0.3 to −0.6'")
  }

  /// A number written as zero, whatever its decimals: "0", "0.0" or "-0.0".
  private static func isZero(_ written: String) -> Bool {
    !written.contains { $0.isNumber && $0 != "0" }
  }

  /// "16–19 of 30": the scale with the range's own decimals, so a 1.25-point question reads 1.25.
  static func range(
    _ range: WritingRange, of max: Double, decimals: Int? = nil, headline: Bool = false
  ) -> String {
    of(self.range(range, decimals: decimals, headline: headline), max: max)
  }

  /// Points already written out, of a question's total: "16–19 of 30", "2 → 21 of 30".
  static func of(_ points: String, max: Double) -> String {
    String(
      localized: "\(points) of \(partPoints(max))",
      table: "Essay", comment: "A range of points of a question's total, like '16–19 of 30'")
  }

  /// A grader's example after its label, without the label it may start with itself.
  static func example(_ example: String) -> String {
    let labeled = { (example: String) in
      String(
        localized: "For example: \(example)", table: "Essay", comment: "A rewrite example")
    }
    let marks = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: ",:，：、"))
    let label = labeled("").trimmingCharacters(in: marks)

    guard !label.isEmpty,
      let repeated = example.range(of: label, options: [.anchored, .caseInsensitive]),
      let next = example[repeated.upperBound...].first, !next.isLetter
    else { return labeled(example) }

    return labeled(
      String(example[repeated.upperBound...].drop { $0.unicodeScalars.allSatisfy(marks.contains) }))
  }

  /// A count of language errors, which is often none.
  static func errors(_ count: Int) -> String {
    count == 0
      ? String(localized: "0 errors", table: "Essay", comment: "An answer with no language errors")
      : String(
        localized: "\(count) errors", table: "Essay", comment: "Language errors in an answer")
  }

  /// The screen's header: what kind of writing this is. The topic is the page's own title.
  static func header(_ unit: WritingPrompt.Unit?) -> String {
    unit == .drill
      ? String(localized: "Writing practice", table: "Essay")
      : String(localized: "Written answer", table: "Essay")
  }

  /// A writing task by the name a learner knows it, before its question is assigned: a drill as
  /// its own short exercise, a whole answer by its line limit when no other task shares it, else by
  /// its place in the test. Without a name from the server, the block's own title.
  static func taskTitle(unit: WritingPrompt.Unit?, task: WritingTaskName?, fallback: String?)
    -> String?
  {
    if unit == .drill {
      return String(
        localized: "Short writing exercise", table: "Essay",
        comment:
          "A few minutes of writing after a lesson, using what it just taught, such as one paragraph of an exam answer."
      )
    }

    guard let task else { return fallback }

    if task.distinctLines, let lines = task.lines {
      return String(
        localized: "Answer the \(String(lines))-line question", table: "Essay",
        comment:
          "A task's name that asks the learner to write their whole answer to one question of an exam's written test, named by the answer's line limit, such as 30 lines. A verb, as in a to-do list."
      )
    }

    return task.total > 1
      ? String(
        localized: "Answer question \(String(task.number))", table: "Essay",
        comment:
          "A task's name that asks the learner to write their whole answer to one question of an exam's written test whose questions share a line limit, named by its place in the test. A verb, as in a to-do list."
      )
      : String(
        localized: "Answer the question", table: "Essay",
        comment:
          "A task's name that asks the learner to write their whole answer to the only question of an exam's written test. A verb, as in a to-do list."
      )
  }

  static func choiceAction(_ choiceGroups: [String]) -> String {
    let groups = choiceGroups.formatted(.list(type: .and).locale(locale))
    return String(localized: "Choose \(groups)", table: "Essay")
  }

  /// A written task that waits for an exam choice says which, on the row it limits; `task` names
  /// the one question that waits when others don't.
  static func choiceLine(_ choiceGroups: [String], task: String? = nil) -> String {
    let groups = choiceGroups.formatted(.list(type: .and).locale(locale))

    guard let task else {
      return String(
        localized: "The questions depend on this choice: \(groups)", table: "Essay",
        comment:
          "Under a written test or question whose question depends on an exam choice the learner hasn't made, such as which specialty they'll take. {groups} names the choices."
      )
    }

    return String(
      localized: "\(task) depends on this choice: \(groups)", table: "Essay",
      comment:
        "Under a written test where one question waits for an exam choice the learner hasn't made. {task} is the question, such as \"The 60-line question\"; {groups} names the choices."
    )
  }

  /// A task named where it labels something rather than asks for it, such as its points on the
  /// written test's page: "The 30-line question", "Question 2", or the notice's name without its
  /// place.
  static func taskName(_ task: WritingTaskName?, title: String) -> String {
    guard let task else { return title }

    if task.distinctLines, let lines = task.lines {
      return String(
        localized: "The \(String(lines))-line question", table: "Essay",
        comment:
          "One question of an exam's written test, named by its line limit, such as 30 lines.")
    }

    return task.total > 1
      ? String(localized: "Question \(String(task.number))", table: "Essay")
      : String(
        localized: "The question", table: "Essay",
        comment: "The only question of an exam's written test.")
  }

  /// The one line a row shows when the day's grading is used up, under the row it limits.
  static func gradingReturns(_ returnsOn: String) -> String {
    let today = PlanDate.today()

    return PlanDate.days(from: today, to: returnsOn) <= 1
      ? String(localized: "Back tomorrow: no more grading today", table: "Essay")
      : String(
        localized: "Back on \(PlanDate.longDay(returnsOn, today: today)): no more grading today",
        table: "Essay")
  }

  static func level(_ level: WritingResult.Level) -> String {
    switch level {
    case .complete:
      String(
        localized: "Complete", table: "Essay", comment: "A criterion of a written answer fully met."
      )
    case .strong:
      String(
        localized: "Good", table: "Essay", comment: "A criterion of a written answer mostly met.")
    case .partial:
      String(
        localized: "Partial", table: "Essay", comment: "A criterion of a written answer half met.")
    case .missing:
      String(
        localized: "Missing", table: "Essay", comment: "A criterion of a written answer not met.")
    }
  }

  /// How many of a level meter's four cells each level fills.
  static func cells(_ level: WritingResult.Level) -> Int {
    switch level {
    case .complete: 4
    case .strong: 3
    case .partial: 2
    case .missing: 0
    }
  }

  /// "Up to 30 lines · 30 points · about 1 hr 10 min": the official clock without "about".
  static func facts(_ writing: WritingPrompt, pacing: WritingPacing?) -> [String] {
    var facts: [String] = []

    if let lines = writing.lines {
      facts.append(
        String(
          localized: "Up to \(lines) lines", table: "Essay",
          comment: "A written question's line limit"))
    }

    if let points = writing.points {
      facts.append(
        String(
          localized: "\(self.points(points)) points", table: "Essay"))
    }

    if let pacing {
      let time = studyDuration(minutes: pacing.minutes)
      facts.append(
        pacing.source == .official
          ? time
          : String(
            localized: "about \(time)", table: "Essay"))
    }

    return facts
  }

  /// "about 23 of 30 lines" ("0 of 30 lines" while empty) and its share of the limit, or the words
  /// written where the question has no line limit.
  static func lineCount(_ text: String, writing: WritingPrompt?) -> WritingCount {
    guard let writing, let limit = writing.lines else {
      let words = WordCount.count(text)
      return WritingCount(
        words: String(
          localized: "\(words) words", table: "Essay", comment: "An answer's word count"),
        isOver: false, share: nil)
    }

    if text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      return WritingCount(
        words: String(localized: "0 of \(limit) lines", table: "Essay"), isOver: false, share: 0)
    }

    let count = WritingLines.count(
      text, charactersPerLine: writing.charactersPerLine,
      maxCharactersPerLine: writing.maxCharactersPerLine, limit: limit)
    let used = count.estimatedLines
    let share = Double(used) / Double(limit)

    if count.ignoredFrom != nil {
      return WritingCount(
        words: String(
          localized: "about \(used) of \(limit) lines · the end won’t be read",
          table: "Essay",
          comment:
            "The approximate line count of a written answer so far past its limit that no handwriting would fit it; the exam's graders won't read its end."
        ),
        isOver: true, share: share)
    }

    return used > limit
      ? WritingCount(
        words: String(
          localized: "about \(used) of \(limit) lines · may not fit on paper",
          table: "Essay",
          comment:
            "The approximate line count of a written answer past its limit at a typical handwriting size; it's still graded in full, since small handwriting could fit it."
        ),
        isOver: true, share: share)
      : WritingCount(
        words: String(localized: "about \(used) of \(limit) lines", table: "Essay"),
        isOver: false, share: share)
  }
}

/// An answer's length as it's written: its words, whether it's past the limit, and its share of
/// the limit (nil without one).
struct WritingCount {
  let words: String
  let isOver: Bool
  let share: Double?
}
