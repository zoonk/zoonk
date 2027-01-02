import Foundation

enum UnderstoodField: String, Equatable, Sendable {
  case displayName
  case purpose
  case targetDate
  case institution
  case reason
  case role
  case targetCourse
  case targetPosition
  case targetScore
  case targetRegion
  case readingScript
  case contentCountry
  case languageFocus
  case instrument

  enum Editor {
    case text
    case date
  }

  var editor: Editor {
    self == .targetDate ? .date : .text
  }
}

struct UnderstoodRow: Identifiable, Equatable {
  let id: String
  let label: LocalizedStringResource
  let value: String
  var badge: LocalizedStringResource?
  var note: String?
  var noteFacts: [String] = []
  var source: UnderstoodSource?
  var field: UnderstoodField?
  var editsMaterial = false
  var canEdit: Bool { field != nil || editsMaterial }
  var editValue: String?
  var suggestedDate: String?
  var choiceDates: [String] = []
  /// A language goal's aim is edited by picking one of these levels, never as free text.
  var aimChoices: [String] = []
  /// A language read in more than one script is edited by picking one of its greetings.
  var scripts: ReadingScripts?
  /// A language goal's focus, edited by picking one of the two, and whether its calls need a
  /// subscription.
  var focus: UnderstoodFocus?
  /// The instrument the goal plays, edited by picking another.
  var instrument: InstrumentChoice?

  /// Edited by picking from a list, which its button opens.
  var picksFromList: Bool {
    !aimChoices.isEmpty || focus != nil || field == .purpose || field == .instrument
  }
}

struct UnderstoodFocus: Equatable {
  let value: LanguageFocus
  let callsRequirePlus: Bool
}

struct UnderstoodSource: Equatable {
  let title: String?
  let url: URL

  /// Past this, a notice's title (often its whole heading, in capitals) reads as its site instead.
  private static let maxTitleLength = 40

  var name: String {
    let host = url.host()?.replacing(/^www\./, with: "") ?? url.absoluteString

    if let title = title?.trimmingCharacters(in: .whitespaces), !title.isEmpty,
      title.count <= Self.maxTitleLength
    {
      return title
    }

    return host
  }
}

struct UnderstoodFacts: Decodable {
  let kind: String
  let displayName: String
  let language: String
  let targetDate: String?
  let targetLanguage: String?
  let targetRegion: String?
  /// The alphabet the learner said they read the language in, such as Latin for Serbian.
  let readingScript: String?
  let details: Details?

  struct Details: Decodable {
    let answered: [String]?
    let institution: String?
    let levelNote: String?
    let nativeLanguage: String?
    let purpose: String?
    let reason: String?
    let role: String?
    let targetCourse: String?
    let targetPosition: String?
    let targetScore: String?
    /// "booked" when each candidate books their own day, so no notice gives it.
    let examDay: String?
    /// Set only for a public exam the learner names, which has an official notice or calendar.
    let examName: String?
    let examSubjects: [String]?
    /// What of the exam the learner said is hard for them, which their plan opens with.
    let weakTopics: [String]?
    let examMonth: Int?
    let examYear: Int?
  }

  init(_ draft: Components.Schemas.PathGoalDraftOutput) throws {
    self = try JSONDecoder().decode(Self.self, from: JSONEncoder().encode(draft))
  }

  init(_ goal: Components.Schemas.PathGoal) throws {
    self = try JSONDecoder().decode(Self.self, from: JSONEncoder().encode(goal))
  }
}

/// What the title already says gets no row of its own.
enum UnderstoodRows {
  /// `countryAsked` keeps the country's row after the learner clears it, so they can pick again.
  /// `today` is the draft's day in its zone, as core counts the goal's days.
  /// `callsRequirePlus`: without a subscription a language plan's calls are locked, so its focus
  /// says so.
  static func rows(
    for goal: Components.Schemas.PathUnderstoodGoal,
    countryAsked: Bool = false,
    callsRequirePlus: Bool = false,
    today: String,
    locale: Locale = .current
  ) -> [UnderstoodRow] {
    guard let facts = try? UnderstoodFacts(goal.draft) else {
      return []
    }

    // The goal is its instrument, so that row stands in for the goal's name.
    let instrument = goal.draft.instrument.flatMap { id in
      goal.instrumentChoices.pickable.first { $0.id == id.value1 }
    }

    var rows = [
      instrument.map {
        UnderstoodRow(
          id: "instrument", label: InstrumentWords.instrument, value: $0.name, field: .instrument,
          editValue: $0.id.rawValue, instrument: $0)
      }
        ?? UnderstoodRow(
          id: "displayName",
          label: LocalizedStringResource(
            "Goal", table: "Onboarding", comment: "Row naming an understood goal"),
          value: facts.displayName, field: .displayName, editValue: facts.displayName)
    ]

    if facts.kind == "exam", let subjects = facts.details?.examSubjects,
      !subjects.allSatisfy({ isSaid($0, in: facts.displayName) })
    {
      rows.append(
        UnderstoodRow(
          id: "examSubjects",
          label: LocalizedStringResource(
            "Subjects", table: "Onboarding", comment: "Exam subjects to choose or review"),
          value: subjects.formatted(.list(type: .and).locale(locale))))
    }

    if facts.kind == "exam", let topics = facts.details?.weakTopics, !topics.isEmpty {
      rows.append(
        UnderstoodRow(
          id: "weakTopics",
          label: LocalizedStringResource(
            "Where to focus", table: "Plan", comment: "Setting: the subjects to focus on"),
          value: topics.formatted(.list(type: .and).locale(locale))))
    }

    if let date = dateRow(facts: facts, examDates: goal.examDates, today: today) {
      rows.append(date)
    }

    rows += languageRows(facts: facts, countryAsked: countryAsked, locale: locale)

    if let country = countryRow(goal) {
      rows.append(country)
    }

    if let purpose = purposeRow(facts: facts, breadth: goal.breadth) {
      rows.append(purpose)
    }

    if let index = rows.firstIndex(where: { $0.id == "readingScript" }),
      let scripts = ReadingScripts(
        language: facts.targetLanguage,
        current: rows[index].editValue.flatMap(ReadingScript.init(rawValue:)),
        choices: goal.scriptChoices)
    {
      rows[index].field = .readingScript
      rows[index].scripts = scripts
    }

    if let target = facts.targetLanguage,
      let index = rows.firstIndex(where: { $0.id == "targetLanguage" })
    {
      rows[index].note = varietyNote(
        language: target, region: facts.targetRegion,
        taughtRegion: goal.regionChoices.first(where: \.taught)?.code)
    }

    rows += detailRows(facts: facts, cutoff: goal.cutoff?.value1)

    // The card's aim row opens the aims it can change to, never free text that sizes nothing.
    if let languageAim = goal.languageAim.flatMap({
      try? PracticeJSON.recode($0, as: LanguageAimView.self)
    }), let index = rows.firstIndex(where: { $0.id == "targetScore" }), !languageAim.choices.isEmpty
    {
      rows[index].aimChoices = languageAim.choices.map(\.aim)

      if let aim = languageAim.aim, let label = aimLabel(aim) {
        rows[index] = UnderstoodRow(
          id: "targetScore", label: rows[index].label,
          value: "\(languageAim.name(of: aim)), \(label)",
          field: .targetScore, editValue: aim, aimChoices: rows[index].aimChoices)
      }
    }

    if let focus = goal.languageFocus.flatMap({ LanguageFocus(rawValue: $0.rawValue) }) {
      rows.append(focusRow(focus, callsRequirePlus: callsRequirePlus))
    }

    if let levelNote = text(facts.details?.levelNote) {
      rows.append(
        UnderstoodRow(
          id: "level",
          label: LocalizedStringResource(
            "What you know", table: "Onboarding",
            comment:
              "Row with what the learner said they already know about their goal's subject, such as \"I know a few things\"."
          ),
          value: levelNote,
          badge: LocalizedStringResource(
            "you said", table: "Onboarding",
            comment: "Marks a level row as the learner's own words")))
    }

    return rows
  }

  /// Main's For row, on a learn goal: what it's for, or a pick on a whole field whose purpose the
  /// words left unsaid, so an overview or a refresh is one tap away.
  static func purposeRow(
    facts: UnderstoodFacts, breadth: Components.Schemas.PathUnderstoodGoal.BreadthPayload?
  ) -> UnderstoodRow? {
    let purpose = facts.details?.purpose.flatMap(GoalPurpose.init(rawValue:))

    guard facts.kind == "learn", purpose != nil || breadth == .field else {
      return nil
    }

    return UnderstoodRow(
      id: "purpose",
      label: LocalizedStringResource(
        "For", table: "Onboarding",
        comment: "[purpose] Row with what a goal is for, such as Use it at work"),
      value: purpose?.label
        ?? String(
          localized: "Choose", table: "Onboarding",
          comment: "The For row's value when the goal's purpose isn't known yet; opens the choices"),
      field: .purpose, editValue: purpose?.rawValue)
  }

  /// Main's focus row: shown for both values, so a reading that missed what the learner asked for
  /// can be corrected before the plan is built.
  static func focusRow(_ focus: LanguageFocus, callsRequirePlus: Bool) -> UnderstoodRow {
    UnderstoodRow(
      id: "languageFocus",
      label: LocalizedStringResource(
        "What to practice most", table: "Plan",
        comment:
          "Titles the choice of what a language plan practices most: conversation, or every skill evenly."
      ),
      value: focus.name,
      note: focus == .conversation
        ? LanguageFocus.conversationLine(callsRequirePlus: callsRequirePlus) : nil,
      field: .languageFocus,
      editValue: focus.rawValue,
      focus: UnderstoodFocus(value: focus, callsRequirePlus: callsRequirePlus))
  }

  /// A country-dependent goal's country, once the words or where the learner lives named it; a
  /// foreign exam's, read-only. Shown even when the title names it: its row is where it changes.
  static func countryRow(_ goal: Components.Schemas.PathUnderstoodGoal) -> UnderstoodRow? {
    guard let country = ContentCountry(goal.contentCountry) else {
      return nil
    }

    let isExam = country.kind == .exam
    let badge: LocalizedStringResource? =
      switch country.source {
      case .said:
        LocalizedStringResource(
          "you said", table: "Onboarding",
          comment: "Marks a level row as the learner's own words")
      case .home:
        LocalizedStringResource(
          "where you live", table: "Onboarding",
          comment:
            "Marks the content country row as the country the learner said they live in, in Settings"
        )
      default:
        nil
      }

    return UnderstoodRow(
      id: "contentCountry",
      label: isExam
        ? LocalizedStringResource(
          "Exam country", table: "Plan",
          comment: "Row with the country an exam belongs to, such as Argentina")
        : LocalizedStringResource(
          "Country", table: "Onboarding",
          comment: "Row with the country a goal's lessons are about, such as Portugal"),
      value: country.name,
      badge: badge,
      field: country.editable ? .contentCountry : nil)
  }

  /// The material the plan follows, by title; pasted text has none. Material with nothing to read
  /// on it, or gone since, is said in the note; with nothing readable, the files stay named so the
  /// note has something to point at.
  static func materialRow(sources: [OnboardingDraftSource], missing: Bool) -> UnderstoodRow? {
    guard !sources.isEmpty || missing else {
      return nil
    }

    let followed = sources.filter { $0.readStatus != .unreadable }
    let unread = sources.filter { $0.readStatus == .unreadable }
    let names = (followed.isEmpty ? sources : followed).map { title(of: $0) }

    return UnderstoodRow(
      id: "material",
      label: LocalizedStringResource(
        "Your material", table: "Onboarding",
        comment: "Header over the material attached to a goal"),
      value: names.joined(separator: ", "),
      note: materialNote(
        followed: followed, unread: unread, missing: missing, attached: sources.count),
      editsMaterial: missing || !unread.isEmpty)
  }

  private static func title(of source: OnboardingDraftSource) -> String {
    source.title.isEmpty
      ? String(
        localized: "Your text", table: "Onboarding", comment: "Pasted material without a title")
      : source.title
  }

  /// Names the one file it couldn't read beside what it follows; several, or files gone since, are
  /// said together.
  private static func materialNote(
    followed: [OnboardingDraftSource], unread: [OnboardingDraftSource], missing: Bool,
    attached: Int
  ) -> String {
    if !missing && unread.isEmpty {
      return String(localized: "Your plan and lessons follow this material", table: "Onboarding")
    }

    if followed.isEmpty {
      return attached > 1
        ? String(
          localized: "We couldn’t read these files, so your plan won’t follow them.",
          table: "Onboarding",
          comment:
            "Under the learner's files on the goal card, when none of them could be read: nothing on them could be read, or they're gone."
        )
        : String(
          localized: "We couldn’t read it, so your plan won’t follow it.",
          table: "Onboarding",
          comment:
            "Under the learner's material on the goal card, when none of it could be read: nothing on it could be read, or it's gone. \"It\" is that material."
        )
    }

    if let only = unread.first, unread.count == 1, !missing {
      return String(
        localized: LocalizedStringResource(
          "Your plan and lessons follow only this material. We couldn’t read “\(title(of: only))”.",
          table: "Onboarding",
          comment:
            "Under the learner's material on the goal card, when nothing could be read on one of their files. \"This material\" is what the row lists; {title} is the file it couldn't read, like \"Notes.jpg\"."
        ))
    }

    // Past the one-file note, a file it couldn't read means two or more weren't read.
    return unread.isEmpty
      ? String(
        localized: "Your plan and lessons follow only this material. We couldn’t read the rest.",
        table: "Onboarding",
        comment:
          "Under the learner's material on the goal card, when some of it is gone. \"This material\" is what the row lists."
      )
      : String(
        localized:
          "Your plan and lessons follow only this material. We couldn’t read the other files.",
        table: "Onboarding",
        comment:
          "Under the learner's material on the goal card, when nothing could be read on several of their files. \"This material\" is what the row lists."
      )
  }

  private static func text(_ value: String?) -> String? {
    guard let value, !value.trimmingCharacters(in: .whitespaces).isEmpty else {
      return nil
    }

    return value
  }

  /// A detail the title already says isn't repeated: fixing the title fixes it. Main's
  /// `isSaidInTitle`: as whole words, ignoring accents and case, so "dev" isn't said in
  /// "development".
  private static func isSaid(_ value: String, in title: String) -> Bool {
    let words = wordsOf(value)
    return !words.trimmingCharacters(in: .whitespaces).isEmpty && wordsOf(title).contains(words)
  }

  private static func wordsOf(_ text: String) -> String {
    let folded = text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
    let words = folded.split { !$0.isLetter && !$0.isNumber }.joined(separator: " ")
    return " \(words) "
  }

  static func languageRows(facts: UnderstoodFacts, countryAsked: Bool = false, locale: Locale)
    -> [UnderstoodRow]
  {
    guard facts.kind == "language", let target = facts.targetLanguage else {
      return []
    }

    let script = facts.readingScript
    let language = locale.varietyName(language: target, region: facts.targetRegion)
    let hasCountry = facts.targetRegion != nil || countryAsked
    let native = text(facts.details?.nativeLanguage) ?? facts.language
    var rows: [UnderstoodRow] = []

    // A country shows even when the title names the language: its row is where it changes.
    if hasCountry || !isSaid(language, in: facts.displayName) {
      rows.append(
        UnderstoodRow(
          id: "targetLanguage",
          label: LocalizedStringResource(
            "Language", table: "Onboarding",
            comment: "[language-label] Row with the language a goal learns"),
          value: language, field: hasCountry ? .targetRegion : nil))
    }

    if let script, let name = locale.localizedString(forScriptCode: script) {
      rows.append(
        UnderstoodRow(
          id: "readingScript",
          label: LocalizedStringResource(
            "Alphabet", table: "Onboarding",
            comment:
              "[script-setting] Setting: the alphabet a language such as Serbian is shown in, Cyrillic or Latin"
          ),
          value: name.labelCased(locale), editValue: script))
    }

    rows.append(
      UnderstoodRow(
        id: "nativeLanguage",
        label: LocalizedStringResource(
          "You speak", table: "Onboarding", comment: "Row with the learner's own language"),
        value: locale.languageTitle(native)))

    return rows
  }

  static func detailRows(
    facts: UnderstoodFacts,
    cutoff: Components.Schemas.TargetCutoff?
  ) -> [UnderstoodRow] {
    func unsaid(_ value: String?) -> String? {
      text(value).flatMap { isSaid($0, in: facts.displayName) ? nil : $0 }
    }

    // A learn goal's place and position show even when its title names them: their rows are where
    // they change.
    func kept(_ value: String?) -> String? {
      facts.kind == "learn" ? text(value) : unsaid(value)
    }

    let details = facts.details
    let course = unsaid(details?.targetCourse)
    let institution = kept(details?.institution)
    let isCareerChange = details?.purpose == "careerChange"
    var rows: [UnderstoodRow] = []

    if let course {
      rows.append(
        UnderstoodRow(
          id: "targetCourse",
          label: LocalizedStringResource(
            "Course", table: "Onboarding", comment: "[degree] Row with the course an exam aims for"),
          value: course,
          note: institution.map {
            String(
              localized: LocalizedStringResource(
                "Where: \($0)", table: "Onboarding",
                comment: "Where the course is; a label, so the place's article doesn't matter"))
          },
          field: .targetCourse, editValue: course))
    } else if let institution {
      rows.append(
        UnderstoodRow(
          id: "institution",
          label: LocalizedStringResource(
            "Where", table: "Onboarding", comment: "Row with the school a goal aims for"),
          value: institution, field: .institution, editValue: institution))
    }

    if let position = kept(details?.targetPosition) {
      rows.append(
        UnderstoodRow(
          id: "targetPosition",
          label: isCareerChange
            ? LocalizedStringResource(
              "The role you want", table: "Onboarding",
              comment: "Row with the role a career change aims for")
            : LocalizedStringResource(
              "Position", table: "Onboarding", comment: "Row with the position an exam is for"),
          value: position, field: .targetPosition, editValue: position))
    }

    if let target = unsaid(details?.targetScore) {
      rows.append(
        UnderstoodRow(
          id: "targetScore",
          label: facts.kind == "language"
            ? LocalizedStringResource(stringLiteral: aimTitle(language: facts.targetLanguage))
            : LocalizedStringResource(
              "Target score", table: "Onboarding", comment: "Row with the score an exam aims for"),
          value: target, field: .targetScore, editValue: target))
    }

    if let cutoff {
      rows.append(cutoffRow(cutoff))
    }

    if let reason = unsaid(details?.reason) {
      rows.append(
        UnderstoodRow(
          id: "reason",
          label: LocalizedStringResource(
            "Reason", table: "Onboarding", comment: "Row with why the learner studies"),
          value: languageReasonLabel(reason) ?? reason, field: .reason, editValue: reason))
    }

    if let role = unsaid(details?.role) {
      rows.append(
        UnderstoodRow(
          id: "role",
          label: isCareerChange
            ? LocalizedStringResource(
              "What you do now", table: "Onboarding",
              comment: "Row with the learner's current work before a career change")
            : LocalizedStringResource(
              "Your role", table: "Onboarding", comment: "Row with the learner's role at work"),
          value: role, field: .role, editValue: role))
    }

    return rows
  }

  /// A reference, never a promise.
  private static func cutoffRow(_ cutoff: Components.Schemas.TargetCutoff) -> UnderstoodRow {
    let number = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(0...1)).rounded(
      rule: ActivityNumberFormat.halfUp
    ).locale(
      .appLanguage)
    let detail = [
      cutoff.course, cutoff.position, cutoff.course == nil ? nil : cutoff.institution,
      cutoff.edition, cutoff.quota,
    ]
    .compactMap { text($0) }

    return UnderstoodRow(
      id: "cutoff",
      label: LocalizedStringResource(
        "Last cut-off", table: "Onboarding", comment: "Row with the last published cut-off score"),
      value: String(
        localized: LocalizedStringResource(
          "\(cutoff.score.formatted(number)) out of \(cutoff.maxScore.formatted(number))",
          table: "Onboarding", comment: "A score on its scale, such as 7 out of 10")),
      noteFacts: detail,
      // Named by its site: a search's page titles are often file names ("Notas-minimas.pdf").
      source: URL(string: cutoff.source.url).map { UnderstoodSource(title: nil, url: $0) })
  }

  /// Mirrors main's `useDateRow`.
  private static func dateRow(
    facts: UnderstoodFacts,
    examDates: [Components.Schemas.OnboardingExamDate],
    today from: String
  ) -> UnderstoodRow? {
    let month = facts.details?.examMonth
    let year = facts.details?.examYear
    // A language certificate's dates come from its official guide, any other exam's from its notice.
    let isGuide = facts.kind == "exam" && facts.targetLanguage != nil

    // Only an exam's date is a fact about the goal; any other goal has none.
    guard facts.kind == "exam" else {
      return nil
    }

    if let targetDate = facts.targetDate, day(targetDate) != nil {
      let official = examDates.first {
        $0.source != nil && !$0.estimated && $0.date == targetDate
      }
      let suggested =
        official == nil
        ? ExamSittings.meantDay(
          days: examDates, month: month, year: year, from: from, goalDate: targetDate
        )
        .flatMap { day in
          day.estimated || examDates.contains { $0.date == targetDate } ? nil : day
        }
        : nil

      return UnderstoodRow(
        id: "targetDate",
        label: examDateLabel,
        value: PlanDate.format(targetDate, .row, today: from),
        note: official.flatMap { daysLeft(until: $0.date, today: from) }
          ?? suggested.map { noticeDayText($0.date, today: from) },
        source: (official ?? suggested)?.source.flatMap(source),
        field: .targetDate, editValue: targetDate, suggestedDate: suggested?.date)
    }

    // A booked exam's day is the learner's own booking, which the date question asks.
    guard facts.details?.examDay != "booked" else {
      return nil
    }

    guard let first = examDates.first else {
      return UnderstoodRow(
        id: "targetDate", label: examDateLabel,
        value: toBeConfirmed(month: month, year: year),
        note: unknownDateNote(
          named: facts.details?.examName?.isEmpty == false, isGuide: isGuide),
        field: .targetDate, editValue: "")
    }

    let estimated = examDates.contains(where: \.estimated)

    if !estimated,
      let kept = keptMonthRow(examDates: examDates, month: month, year: year, from: from)
        ?? sittingChoiceRow(examDates: examDates, month: month, from: from)
    {
      return kept
    }

    let sitting =
      ExamSittings.learnerSitting(
        days: examDates, from: from,
        goalDate: ExamSittings.namedMonthStart(month: month, year: year, from: from))
      ?? examDates
    let shown = sitting.first ?? first

    return UnderstoodRow(
      id: "examDates",
      label: sitting.count == 1
        ? examDateLabel
        : LocalizedStringResource(
          "Exam dates", table: "Onboarding", comment: "Row with an exam's dates over several days"),
      value: examDaysText(sitting),
      note: estimated
        ? String(
          localized: LocalizedStringResource(
            "From its usual dates. We’ll tell you when the official ones are out.",
            table: "Onboarding", comment: "Under exam dates estimated from past years"))
        : daysLeft(until: shown.date, today: from),
      source: estimated ? nil : shown.source.flatMap(source),
      field: .targetDate, editValue: shown.date)
  }

  private static let examDateLabel = LocalizedStringResource(
    "Exam date", table: "Onboarding", comment: "Row with an exam's date")

  private static func keptMonthRow(
    examDates: [Components.Schemas.OnboardingExamDate],
    month: Int?,
    year: Int?,
    from: String
  ) -> UnderstoodRow? {
    let noticeDay = ExamSittings.meantDay(
      days: examDates, month: month, year: year, from: from, goalDate: nil)
    let kept =
      noticeDay.map {
        ExamSittings.keptMonthStart(month: month, year: year, noticeDay: $0.date, today: from)
      }
      ?? ExamSittings.namedMonthStart(month: month, year: year, from: from)

    guard let kept, day(kept) != nil else {
      return nil
    }

    return UnderstoodRow(
      id: "targetDate", label: examDateLabel,
      value: PlanDate.format(kept, .rowMonth, today: from),
      note: noticeDay.map { noticeDayText($0.date, today: from) },
      source: noticeDay?.source.flatMap(source),
      field: .targetDate, editValue: kept, suggestedDate: noticeDay?.date)
  }

  /// Until the learner picks, the plan counts down to the first sitting.
  private static func sittingChoiceRow(
    examDates: [Components.Schemas.OnboardingExamDate],
    month: Int?,
    from: String
  ) -> UnderstoodRow? {
    let open = ExamSittings.openSittings(count: 3, days: examDates, from: from)

    guard month == nil, ExamSittings.hasSeveral(examDates), let first = open.first,
      open.count >= 2
    else {
      return nil
    }

    return UnderstoodRow(
      id: "examDates", label: examDateLabel,
      value: String(
        localized: LocalizedStringResource(
          "Pick your date", table: "Onboarding",
          comment: "An exam held several times a year whose sitting isn't picked yet")),
      note: String(
        localized: LocalizedStringResource(
          "This exam is held several times a year. Until you pick one, your plan uses the first.",
          table: "Onboarding", comment: "Under the sittings of an exam held several times a year")),
      source: first.source.flatMap(source),
      field: .targetDate, editValue: first.date, choiceDates: open.map(\.date))
  }

  /// Only a public exam the learner names has a notice or a calendar; a class test on their notes
  /// doesn't.
  private static func unknownDateNote(named: Bool, isGuide: Bool) -> String? {
    guard named else { return nil }

    return isGuide
      ? String(
        localized: LocalizedStringResource(
          "The official date comes out on the exam’s official calendar.",
          table: "Onboarding", comment: "Under an exam date that isn't out yet"))
      : String(
        localized: LocalizedStringResource(
          "The official date comes out in the exam’s notice.",
          table: "Onboarding", comment: "Under an exam date that isn't out yet, from its notice"))
  }

  private static func noticeDayText(_ isoDate: String, today: String) -> String {
    let date = PlanDate.format(isoDate, .sentence, today: today)
    return String(
      localized: "The official exam date is \(date). Use it?", table: "Onboarding"
    )
  }

  private static func examDaysText(_ days: [Components.Schemas.OnboardingExamDate]) -> String {
    let sameYear = Set(days.map { yearOf($0.date) }).count == 1

    return days.indices.compactMap { index -> String? in
      guard day(days[index].date) != nil else {
        return nil
      }

      return PlanDate.format(
        days[index].date, .row, today: days[index].date,
        year: sameYear && index < days.count - 1 ? .never : .always)
    }
    .formatted(.list(type: .and))
  }

  private static func yearOf(_ isoDate: String) -> Int {
    Int(isoDate.prefix(4)) ?? 0
  }

  private static func toBeConfirmed(month: Int?, year: Int?) -> String {
    guard let year else {
      return String(
        localized: LocalizedStringResource(
          "To be confirmed", table: "Onboarding", comment: "An exam date that isn't out yet"))
    }

    guard let month, let start = PlanDate.date("\(year)-\(month)-1") else {
      return String(
        localized: LocalizedStringResource(
          "unconfirmedExamYear", defaultValue: "\(String(year)), to be confirmed",
          table: "Onboarding",
          comment:
            "[bare-year-row] An exam date that isn't out yet, with the year the learner named"))
    }

    return String(
      localized: LocalizedStringResource(
        "\(PlanDate.format(PlanDate.isoDate(start), .rowMonth, today: "", year: .always)), to be confirmed",
        table: "Onboarding",
        comment:
          "[formatted-date-row] An exam date that isn't out yet, with the month the learner named"))
  }

  private static func daysLeft(until isoDate: String, today: String) -> String? {
    guard day(isoDate) != nil else {
      return nil
    }

    let days = max(0, PlanDate.days(from: today, to: isoDate))

    return String(
      localized: LocalizedStringResource(
        "\(days) days left", table: "Onboarding", locale: .appLanguage,
        comment: "Days until a goal's date"))
  }

  private static func source(
    _ value: Components.Schemas.OnboardingExamDate.SourcePayload
  ) -> UnderstoodSource? {
    URL(string: value.url).map { UnderstoodSource(title: value.title, url: $0) }
  }

  static func day(_ isoDate: String) -> Date? {
    PlanDate.date(isoDate, calendar: .isoLocal)
  }
}
