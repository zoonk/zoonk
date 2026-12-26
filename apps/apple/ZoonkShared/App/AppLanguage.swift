import Foundation

extension Locale {
  static let appLanguage = formattingLocale(Bundle.main.preferredLocalizations.first ?? "en")
}

extension ActivityNumberFormat {
  static func guess(_ value: Double, unit: String?, digits: Int? = nil) -> String {
    guess(value, unit: unit, digits: digits, locale: .appLanguage)
  }

  static func format(
    _ value: Double,
    unit: String? = nil,
    signed: Bool = false,
    digits: Int? = nil,
    grouping: Bool = true,
    compact: Bool = false
  ) -> String {
    format(
      value, unit: unit, signed: signed, digits: digits, grouping: grouping, compact: compact,
      locale: .appLanguage)
  }

  static func unitLeads(_ unit: String) -> Bool {
    unitLeads(unit, locale: .appLanguage)
  }
}

extension FormatStyle where Self == FloatingPointFormatStyle<Double>.Percent {
  /// A 0 to 1 share as a percentage, whole unless `digits` allows decimals.
  static func share(digits: Int = 0) -> Self {
    ActivityNumberFormat.share(digits: digits, locale: .appLanguage)
  }
}

extension RichTextTypography {
  static func typesetNumbers(in text: AttributedString) -> AttributedString {
    typesetNumbers(in: text, locale: .appLanguage)
  }
}

extension LessonGrading {
  static func grade(
    _ answer: LessonAnswer,
    step: LessonStep,
    gradeActivity: ((ActivityStepContent, ActivityAnswer) -> Bool)? = nil
  ) -> LocalGrade? {
    if case .activity(let content) = step.content, case .activity(let activity) = answer,
      content.usesControls, let value = content.reading(activity)
    {
      return grade(
        answer, step: step, locale: .appLanguage, controlValue: value,
        readingText: content.renderer?.readingText?(content, activity, value),
        gradeActivity: gradeActivity)
    }
    return grade(answer, step: step, locale: .appLanguage, gradeActivity: gradeActivity)
  }
}

extension LessonVisualValue {
  static func format(_ value: Double, unit: String? = nil, grouping: Bool = true) -> String {
    format(value, unit: unit, grouping: grouping, locale: .appLanguage)
  }
}

extension LessonPlotLayout {
  init(_ plot: LessonPlot, width: Double, measure: Measure) {
    self.init(plot, width: width, measure: measure, locale: .appLanguage)
  }

  static func scale(
    _ plot: LessonPlot, text: Double, width: Double, measure: Measure
  ) -> Double {
    scale(plot, text: text, width: width, measure: measure, locale: .appLanguage)
  }
}

extension LessonTodayChoices {
  static let standard = LessonTodayChoices(
    today: { day(of: .now, in: .current) },
    read: { UserDefaults.standard.string(forKey: $0.rawValue) },
    write: { choice, value in UserDefaults.standard.set(value, forKey: choice.rawValue) })
}
