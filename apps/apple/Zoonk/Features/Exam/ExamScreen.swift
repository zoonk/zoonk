import SwiftUI

struct ExamScreen: View {
  @Environment(ExamStore.self) private var store
  @Environment(PlanStore.self) private var plan
  var opensAtSpeaking = false

  var body: some View {
    ShownGoalPage { goal in
      ExamContent(
        exam: store.exam(goalId: goal.id), options: store.mockOptions(goalId: goal.id),
        opensAtSpeaking: opensAtSpeaking
      )
      .loads(
        goal.kind == .exam ? [plan.standing(goalId: goal.id), plan.syllabus(goalId: goal.id)] : [],
        refreshable: false)
    }
  }
}

private struct ExamContent: View {
  let exam: Resource<ExamView>
  let options: Resource<MockOptions>
  let opensAtSpeaking: Bool

  var body: some View {
    content
      .loads(exam, options)
  }

  @ViewBuilder
  private var content: some View {
    switch exam.state {
    case .idle, .loading:
      PageLoading()
        .barTitleAfterHero(
          String(localized: "Your exam", table: "Exam", comment: "Exam page title"))
    case .empty, .failed(.notFound):
      StateMessage {
        Label {
          Text("Your exam", tableName: "Exam", comment: "Exam page title")
        } icon: {
          Image(systemName: "graduationcap")
        }
      } description: {
        Text(
          "Your exam’s areas, how ready you are for each, and its mock exams.", tableName: "Exam",
          comment: "What the exam page shows, for a goal that isn't an exam")
      }
      .lonePage()
    case .failed:
      PageLoadFailure {
        Label {
          Text("Your exam didn’t load", tableName: "Exam", comment: "Loading the exam failed")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await exam.refresh()
      }
    case .loaded(let view):
      ExamList(exam: view, options: options.value, opensAtSpeaking: opensAtSpeaking)
    }
  }
}

struct ExamList: View {
  @Environment(PlanStore.self) private var plan
  @Environment(AppRouter.self) private var router
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  let exam: ExamView
  let options: MockOptions?
  var opensAtSpeaking = false
  @State private var result = ExamResultForm()
  @State private var dateChange = VisitRequest<Bool>()
  /// False when the result didn't save, while the learner is on the page.
  @State private var resultSave = VisitRequest<Bool>()
  @State private var checklist: Set<ExamView.ChecklistItem> = []
  @State private var reporting: FeedbackContext?
  /// Opened at its Speaking section, the page lands there once, not again on coming back to it.
  @State private var landedAtSpeaking = false
  @State private var openSpeakingTask: String?
  @State private var sheet: ExamSheet?
  /// What a sheet leads to, opened once it's down.
  @State private var afterSheet: AppLink?

  var body: some View {
    panes
      // Above the panes: the rows that open these move between them on a resize or a fold.
      .presentsSheet(item: $sheet, onDismiss: finishSheet) { sheet in
        switch sheet {
        case .preparation:
          PlanStandingSheet(goalID: exam.goalId, completed: nil, leave: leaveSheet)
        case .format:
          DetailsSheet(title: ExamFormatSection.title(days: exam.format.count)) {
            ExamFormatSection(exam: exam)
          }
        case .mocks:
          ExamMocksSheet(exam: exam, offersMock: offersMock) { leaveSheet(.route($0)) }
        case .scoring:
          ExamScoringSheet(exam: exam)
        }
      }
      .bottomBar { bar }
      .onVisitEnd {
        dateChange.leave()
        resultSave.leave()
      }
      .barTitleAfterHero(exam.examName)
      .pageOptions(
        inHeader: horizontalSizeClass == .regular && !isStacked,
        label: Text("Exam options", tableName: "Exam", comment: "Spoken label of the exam's … menu")
      ) {
        ReportProblemItem {
          reporting = FeedbackContext(screen: "exam")
        }
      }
      .reportProblemSheet($reporting)
  }

  private var panes: some View {
    PaneBeside(paneEdge: .trailing, primaryShare: 0.55) {
      ScrollViewReader { proxy in
        ZoonkList {
          ExamSubjectsSection(exam: exam)
          about
        }
        .task { await openAtSpeaking(proxy) }
      }
    } content: { isBeside in
      ScrollViewReader { proxy in
        ZoonkList {
          ForEach(ExamPart.order(isBeside: isBeside), id: \.self) { part in
            switch part {
            case .moment: moment
            case .mocks: ExamMocksSection(exam: exam)
            case .map:
              if let syllabus = plan.syllabus(goalId: exam.goalId).value, syllabus.hasSubjectPages {
                PlanSyllabusSection(goalKind: .exam, syllabus: syllabus)
              }
              map
            case .speaking:
              ExamSpeakingSection(
                exam: exam, pinsAction: pinsSpeakingAction, openTask: $openSpeakingTask)
            case .subjects: ExamSubjectsSection(exam: exam)
            case .about: about
            }
          }
        }
        .task { await openAtSpeaking(proxy) }
      }
    }
  }

  /// Main's `?section=speaking`: the page opens with its Speaking section at the top. The list
  /// places rows it hasn't drawn by an estimate, so it scrolls again once they're measured.
  private func openAtSpeaking(_ proxy: ScrollViewProxy) async {
    guard opensAtSpeaking, !landedAtSpeaking else {
      return
    }

    proxy.scrollTo(ExamSpeakingSection.place, anchor: .top)
    try? await Task.sleep(for: .milliseconds(150))

    if !Task.isCancelled {
      proxy.scrollTo(ExamSpeakingSection.place, anchor: .top)
      landedAtSpeaking = true
    }
  }

  @ViewBuilder
  private var bar: some View {
    let runningId = exam.runningMocks.first?.id ?? options?.running?.id
    if let options, runningId != nil || options.offersMock, !exam.isLastDays {
      Button {
        if let runningId {
          router.open(.mock(blockId: runningId))
        } else {
          router.open(.mockChooser)
        }
      } label: {
        if runningId != nil {
          Text("Continue your mock exam", tableName: "Mock", comment: "A running mock")
        } else {
          Text("Take a mock exam", tableName: "Exam")
        }
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    } else if pinsSpeakingAction {
      ExamSpeakingMockAction(goalId: exam.goalId)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    }
  }

  @ViewBuilder
  private var moment: some View {
    ExamHero(exam: exam, change: dateChange)

    // The day before and on the day, the page is what to bring.
    if exam.stage == .dayBefore || exam.stage == .examDay {
      ExamChecklistSection(items: exam.checklist, tools: exam.tools, checked: $checklist)
    }

    if exam.takesResult {
      ExamResultSection(exam: exam, form: $result, saving: resultSave)
        // Read again, the exam says what's saved, also when it was corrected elsewhere.
        .onChange(of: exam.result) { result.saved = nil }
    }
  }

  private var pinsSpeakingAction: Bool {
    exam.speakingMock != nil && !exam.speakingMockPaused
      && (exam.isLastDays || (exam.runningMocks.isEmpty && options?.offersMock == false))
  }

  /// An exam with no format shows what's on it after the mocks, as main's page does.
  @ViewBuilder
  private var map: some View {
    if exam.format.isEmpty, let map = exam.map, !map.subjects.isEmpty {
      ExamMapSection(map: map)
    }
  }

  private func finishSheet() {
    if let link = afterSheet {
      afterSheet = nil
      router.open(link: link)
    }
  }

  private func leaveSheet(_ link: AppLink) {
    afterSheet = link
    sheet = nil
  }

  private var offersMock: Bool {
    options?.offersMock == true && exam.runningMocks.isEmpty
  }

  @ViewBuilder
  private var about: some View {
    let mocksRow = exam.isLastDays && (MockColumns.has(exam) || offersMock)
    let formatRow = !exam.format.isEmpty && !exam.isLastDays

    let preparation = plan.standing(goalId: exam.goalId).value?.preparation
    // The number its sheet leads with.
    let lead = preparation?.leadScore(
      subjects: plan.syllabus(goalId: exam.goalId).value?.subjects ?? [])
    if preparation != nil || mocksRow || formatRow || ExamScoringSheet.has(exam) {
      Section {
        if let preparation {
          ExamSheetRow(
            title: String(
              localized: "Your preparation", table: "Plan",
              comment: "Title of the exam preparation sheet"),
            systemImage: "gauge.with.needle",
            trailing: lead.map { Text(verbatim: $0.text) }
              ?? Text(preparation.value, format: .share())
          ) { sheet = .preparation }
        }
        if mocksRow {
          ExamMocksRow(exam: exam) { sheet = .mocks }
        }

        if formatRow {
          ExamFormatRow(exam: exam) { sheet = .format }
        }

        if ExamScoringSheet.has(exam) {
          ExamSheetRow(title: ExamScoringSheet.title, systemImage: "scalemass") {
            sheet = .scoring
          }
        }
      }
    }
  }
}

private enum ExamSheet: Identifiable {
  case preparation
  case format
  case mocks
  case scoring

  var id: Self { self }
}

private struct ExamHero: View {
  @Environment(\.pageOptions) private var options
  @Environment(PlanStore.self) private var plan
  let exam: ExamView
  let change: VisitRequest<Bool>

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 24) {
        PageHeader(exam.examName) { options }
        ExamDays(exam: exam)
      }
      .listRowSeparator(.hidden)

    }

    let noticeDay = exam.noticeDay.flatMap { day in
      studyDate(day.date) == nil
        ? nil : (date: day.date, dayNumber: day.dayNumber, estimated: day.estimated)
    }

    if !exam.isLastDays, noticeDay != nil || exam.noSitting != nil {
      Section {
        NoticeDatesCard(
          noticeDay: noticeDay,
          noSitting: exam.noSitting.map { (month: $0.month, closest: $0.closest) },
          isBusy: change.isRunning, use: useDate
        ) {
          if change.outcome == false {
            FailureLine(
              message: LocalizedStringResource(
                "That didn’t go through. Try again in a moment.", table: "Exam",
                comment: "Changing the date failed"))
          }
        }
      }
    }
  }

  private func useDate(_ date: String) {
    change.run { [plan, goalId = exam.goalId] in
      switch await plan.change(goalId: goalId, edits: [.examDate(date)]) {
      case .done(.applied), .done(.saved), .done(.undone), .done(.unchanged): return true
      case .done(.invalid), .failed: return false
      case .obsolete: return nil
      }
    }
  }
}

private struct ExamDays: View {
  let exam: ExamView

  var body: some View {
    let days = exam.days.filter { studyDate($0.date) != nil }

    if exam.namedMonth {
      VStack(alignment: .leading, spacing: 12) {
        if !days.isEmpty {
          FactSegments(days.map { monthText($0.date) })
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }

        ExamDateTag(exam: exam)
        countdown
      }
    } else if exam.stage == .dayBefore || exam.stage == .examDay, !exam.daysEstimated,
      let coming = comingDay(days)
    {
      comingDayView(coming.day, index: coming.index, count: days.count)
    } else if !days.isEmpty {
      VStack(alignment: .leading, spacing: 12) {
        leaves(days, size: .row)
        ExamDateTag(exam: exam)
        countdown
      }
    }
  }

  /// Main's `Countdown`: only in the last 30 days, as Learn says it; before then the date is the
  /// fact, never a count.
  @ViewBuilder
  private var countdown: some View {
    if let days = exam.daysLeft, days > 0, days <= 30 {
      Group {
        if exam.daysEstimated {
          Text(
            "In ~\(days) days", tableName: "Exam",
            comment: "Under an exam's estimated days, in its last 30: about how long until it")
        } else {
          Text(
            "In \(days) days", tableName: "Exam",
            comment: "Under an exam's days, in its last 30: how long until it")
        }
      }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
    }
  }

  private func leaves(_ days: [ExamView.Day], size: DateLeaf.Size) -> some View {
    HStack(alignment: .top, spacing: size == .page ? 16 : 8) {
      ForEach(Array(days.enumerated()), id: \.element.date) { index, day in
        VStack(spacing: 8) {
          DateLeaf(isoDate: day.date, size: size, today: PlanDate.today())

          if let name = dayName(index, count: days.count) {
            Text(name)
              .typeStyle(.meta)
              .foregroundStyle(.mutedForeground)
          }
        }
        .accessibilityElement(children: .combine)
      }
    }
    .fixedSize()
  }

  private func comingDay(_ days: [ExamView.Day]) -> (day: ExamView.Day, index: Int)? {
    let today = PlanDate.today()
    guard let index = days.firstIndex(where: { $0.date >= today }) else { return nil }
    return (days[index], index)
  }

  private func comingDayView(_ day: ExamView.Day, index: Int, count: Int) -> some View {
    let facts = [day.startTime.flatMap(examTimeOfDay), dayName(index, count: count)]
      .compactMap(\.self)

    return FlowLayout(spacing: 24, rowSpacing: 12) {
      DateLeaf(isoDate: day.date, size: .page, soon: true, today: PlanDate.today())

      VStack(alignment: .leading, spacing: 8) {
        Group {
          if exam.stage == .dayBefore {
            Text("Tomorrow", tableName: "Exam", comment: "The exam is tomorrow")
          } else {
            Text("Today", tableName: "Exam", comment: "The exam is today")
          }
        }
        .typeStyle(.momentReadout)
        .foregroundStyle(Color(.foreground))

        if !facts.isEmpty {
          FactSegments(facts)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }
      }
    }
    .accessibilityElement(children: .combine)
  }

  private func dayName(_ index: Int, count: Int) -> String? {
    count > 1
      ? String(localized: "Day \(index + 1)", table: "Exam", comment: "An exam day") : nil
  }

  /// "November 2027": the month alone, as the notice names it.
  private func monthText(_ isoDate: String) -> String {
    let text = PlanDate.format(isoDate, .sentenceMonth, today: PlanDate.today(), year: .always)
    return text.prefix(1).uppercased() + text.dropFirst()
  }
}

/// Main's `DateTag`: a small tag after the facts that opens one sentence on where the dates come
/// from while they aren't set.
private struct ExamDateTag: View {
  @Environment(AppRouter.self) private var router
  let exam: ExamView

  var body: some View {
    if let tag {
      Button {
        router.present(.examDateNote(label: tag.label, text: tag.text))
      } label: {
        Text(tag.label)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .underline(pattern: .dot, color: .faint)
          // A 44pt target that leaves the tag right under the facts, like main's `hit-area`.
          .padding(.vertical, 14)
          .contentShape(.rect)
          .padding(.vertical, -14)
      }
      .buttonStyle(.plain)
    }
  }

  private var tag: (label: String, text: String)? {
    if exam.noticeDay != nil || exam.noSitting != nil {
      return nil
    }

    if exam.namedMonth {
      return (
        String(localized: "Day not set yet", table: "Exam"),
        String(localized: "We’ll tell you the day once it’s set.", table: "Exam")
      )
    }

    return exam.daysEstimated
      ? (
        String(
          localized: "Estimated dates", table: "Exam", comment: "Tag after estimated exam dates"),
        String(
          localized: "The official dates aren’t out yet. We’ll tell you when they are.",
          table: "Exam", comment: "Opened from the Estimated dates tag")
      )
      : nil
  }
}

/// The score is optional and so is knowing whether they passed; either is enough.
private struct ExamResultSection: View {
  private enum Field {
    case score
    case maxScore
  }

  @Environment(ExamStore.self) private var store
  let exam: ExamView
  @Binding var form: ExamResultForm
  /// The page's, above its panes.
  let saving: VisitRequest<Bool>
  @FocusState private var focusedField: Field?

  private var scale: String {
    exam.scoring.scale?.rawValue ?? (exam.scoring.method == .irt ? "irt" : "points")
  }

  /// What's saved, on the scale this form asks for: a score on another can't be said here.
  private var scored: ExamView.Result? {
    exam.result.flatMap { $0.scale == scale ? $0 : nil }
  }

  private var score: Binding<String> {
    Binding {
      form.score ?? Self.text(scored?.score)
    } set: {
      form.score = $0
    }
  }

  private var maxScore: Binding<String> {
    Binding {
      form.maxScore ?? Self.text(scored?.maxScore)
    } set: {
      form.maxScore = $0
    }
  }

  private var passed: Binding<ExamResultForm.Passed> {
    Binding {
      form.passed ?? ExamResultForm.Passed(exam.result?.passed)
    } set: {
      form.passed = $0
    }
  }

  private static func text(_ saved: Double?) -> String {
    saved.map {
      ActivityNumberFormat.format($0, digits: 2, grouping: false, locale: .appLanguage)
    } ?? ""
  }

  private static func number(_ text: String) -> Double? {
    parseLocalizedNumber(text, locale: .appLanguage)
  }

  private var parsedScore: Double? { Self.number(score.wrappedValue) }

  /// An untouched score goes out as it was saved, on whatever scale: a save replaces the whole
  /// result.
  private var kept: ExamView.Result? {
    form.score == nil && form.maxScore == nil ? exam.result : nil
  }

  private var canSave: Bool {
    let unreadable = [score.wrappedValue, maxScore.wrappedValue].contains {
      !$0.isEmpty && Self.number($0) == nil
    }

    let changed =
      score.wrappedValue != Self.text(scored?.score)
      || maxScore.wrappedValue != Self.text(scored?.maxScore)
      || passed.wrappedValue != ExamResultForm.Passed(exam.result?.passed)

    return changed && !unreadable
      && (parsedScore != nil || kept?.score != nil || passed.wrappedValue != .unknown)
  }

  private var savedLine: String? {
    guard saving.outcome != false, form.saved != nil || exam.result != nil else {
      return nil
    }

    // What was just sent, until the page's own result is read again.
    if let score = form.saved.map(\.score) ?? exam.result?.score {
      return String(
        localized: "Result saved: \(MockLabels.number(score)). Thank you for telling us.",
        table: "Exam", comment: "A reported result")
    }

    return String(
      localized: "Result saved. Thank you for telling us.", table: "Exam",
      comment: "A reported result without a score")
  }

  var body: some View {
    Section {
      if let savedLine {
        Label {
          Text(savedLine)
        } icon: {
          Image(systemName: "checkmark.circle.fill").foregroundStyle(.success)
        }
      }

      LabeledTextField(text: score, prompt: scoreLabel) {
        scoreLabel
      }
      .keyboardType(.decimalPad)
      .focused($focusedField, equals: .score)
      // The decimal pad has no Return key and covers the rows under the field, "Did you pass?" and
      // Save among them, until it closes. Declared once: the bar serves both fields, and a section's
      // modifier would repeat it on every row.
      .toolbar {
        ToolbarItemGroup(placement: .keyboard) {
          Spacer()

          Button(role: .confirm) {
            focusedField = nil
          }
        }
      }

      if scale == "points" {
        let outOf = Text("out of", tableName: "Exam", comment: "The score's maximum")
        LabeledTextField(text: maxScore, prompt: outOf) { outOf }
          .keyboardType(.decimalPad)
          .focused($focusedField, equals: .maxScore)
      }

      Picker(selection: passed) {
        Text("Yes", tableName: "Exam", comment: "[pass-option] Passed").tag(
          ExamResultForm.Passed.yes)
        Text("No", tableName: "Exam", comment: "[pass-option] Didn't pass").tag(
          ExamResultForm.Passed.no)
        Text("Not yet", tableName: "Exam", comment: "[pass-status] Doesn't know yet")
          .tag(ExamResultForm.Passed.unknown)
      } label: {
        Text("Did you pass?", tableName: "Exam", comment: "Asks whether the learner passed")
      }
      .font(.body)

      if saving.outcome == false {
        FailureLine(
          message: LocalizedStringResource(
            "That didn’t go through. Try again in a moment.", table: "Exam",
            comment: "Saving the result failed"))
      }

      BusyButton(isBusy: saving.isRunning, action: save) {
        Text("Save my result", tableName: "Exam", comment: "Saves the official result")
      }
      .buttonStyle(.outline)
      .disabled(!saving.isRunning && !canSave)
    } header: {
      SectionTitle(
        Text("How did it go?", tableName: "Exam", comment: "Asks for the official result"))
    } footer: {
      SectionFooter {
        Text(
          "Add your official result when it comes out. You can change it later.", tableName: "Exam",
          comment: "Under the official result form")
      }
    }
  }

  private var scoreLabel: Text {
    switch scale {
    case "ap": Text("Your AP score (1 to 5)", tableName: "Exam", comment: "AP score field")
    case "irt":
      Text(
        "Your score (the average, if there are several)", tableName: "Exam",
        comment: "IRT score field")
    case "sat": Text("Your total score (400 to 1600)", tableName: "Exam", comment: "SAT field")
    case "toefl": Text("Your total band (1 to 6)", tableName: "Exam", comment: "TOEFL field")
    default: Text("Your score", tableName: "Exam", comment: "Score field")
    }
  }

  private func save() {
    let input = ExamResultInput(
      maxScore: kept.map(\.maxScore)
        ?? (scale == "points" ? Self.number(maxScore.wrappedValue) : nil),
      passed: passed.wrappedValue == .unknown ? nil : passed.wrappedValue == .yes,
      scale: kept.map(\.scale) ?? (parsedScore == nil ? nil : scale),
      score: kept.map(\.score) ?? parsedScore)

    saving.run { [store, goalId = exam.goalId] in
      switch await store.reportResult(goalId: goalId, input) {
      case .done(let saved): saved
      case .failed: false
      case .obsolete: nil
      }
    } then: { saved in
      guard saved == true else {
        return
      }

      form.saved = input
      if let savedLine {
        announcePolitely(savedLine)
      }
    }
  }
}

private struct ExamResultForm {
  enum Passed: Hashable {
    case yes
    case no
    case unknown

    init(_ passed: Bool?) {
      self = passed.map { $0 ? .yes : .no } ?? .unknown
    }
  }

  /// What the learner changed; nil shows what's saved.
  var score: String?
  var maxScore: String?
  var passed: Passed?
  /// The result last saved, never what's being typed. It describes the data, so it stays on the
  /// next visit.
  var saved: ExamResultInput?
}

private struct ExamMocksSection: View {
  @Environment(AppRouter.self) private var router
  let exam: ExamView

  var body: some View {
    if !exam.isLastDays, MockColumns.has(exam) {
      Section {
        MockColumns(exam: exam) { router.open($0) }
          .padding(.vertical, 4)
          .layoutBlock(.graphic)
      } header: {
        SectionTitle(Text("Mock exams", tableName: "Exam", comment: "The exam's mocks")) {
          if !exam.mocks.isEmpty {
            if exam.mocks.allSatisfy({ $0.scoring == .net }) {
              Text("Score", tableName: "Exam", comment: "What a mock's column measures")
            } else {
              mockRightAnswers
            }
          }
        }
      }
    }
  }
}

extension ExamView {
  fileprivate var isLastDays: Bool {
    stage == .dayBefore || stage == .examDay || stage == .afterExam
  }
}

private struct ExamSubjectsSection: View {
  let exam: ExamView

  var body: some View {
    if !exam.isLastDays, let subjects = exam.progress?.subjects, !subjects.isEmpty {
      Section {
        ForEach(subjects) { subject in
          ExamAreaRow(name: subject.name, share: Double(subject.percents.last ?? 0) / 100)
        }
      } header: {
        SectionTitle(Text("By subject", tableName: "Exam", comment: "Each subject's latest result"))
        {
          if !exam.mocks.isEmpty, exam.mocks.allSatisfy({ $0.scoring == .net }) {
            mockRightAnswers
          }
        }
      }
    }
  }
}

private struct ExamMocksRow: View {
  static let title = Text("Mock exams", tableName: "Exam", comment: "The exam's mocks")

  let exam: ExamView
  let open: () -> Void

  var body: some View {
    ExamSheetRow(
      title: Self.title,
      systemImage: "timer",
      trailing: exam.mocks.isEmpty
        ? nil
        : Text(
          "\(exam.mocks.count) taken", tableName: "Exam",
          comment: "[mock-exam-count] How many mock exams the learner took, after “Mock exams”"),
      open: open)
  }
}

private struct ExamMocksSheet: View {
  let exam: ExamView
  let offersMock: Bool
  /// Closes the sheet, then opens a column or the chooser.
  let leave: (AppRoute) -> Void

  var body: some View {
    DetailsSheet(title: ExamMocksRow.title) {
      Section {
        if MockColumns.has(exam) {
          MockColumns(exam: exam) { leave($0) }
            .padding(.vertical, 4)
        }

        if offersMock {
          Button {
            leave(.mockChooser)
          } label: {
            Text("New mock exam", tableName: "Exam", comment: "Opens the mock chooser")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
          .listRowSeparator(.hidden)
        }
      }
    }
  }
}

private struct ExamFormatRow: View {
  let exam: ExamView
  let open: () -> Void

  var body: some View {
    let questions = exam.format.flatMap(\.parts).reduce(0) {
      $0 + ($1.written ? 0 : $1.questions ?? 0)
    }

    ExamSheetRow(
      title: ExamFormatSection.title(days: exam.format.count),
      systemImage: "calendar",
      trailing: questions > 0
        ? Text(
          "\(questions) questions", tableName: "Exam",
          comment: "[assessment-count] The number of questions in an exam or a mock exam.")
        : nil,
      open: open)
  }
}

struct ExamFormatSection: View {
  let exam: ExamView

  var body: some View {
    Section {
      ForEach(exam.format, id: \.day) { day in
        ListRow(
          title(day),
          descriptionFacts: facts(day),
          footnote: papers(day)
        ) {
          EmptyView()
        } trailing: {
          EmptyView()
        }
      }
    }
  }

  static func title(days: Int) -> Text {
    switch days {
    case 1: Text("The exam day", tableName: "Exam", comment: "A one-day exam's format")
    case 2: Text("The two days", tableName: "Exam", comment: "A two-day exam's format")
    default: Text("The \(days) days", tableName: "Exam", comment: "An exam's days")
    }
  }

  /// "Day 2 · Sun, Nov 14 at 1:30 PM", as main's day row: its number only when there are several.
  private func title(_ day: ExamView.FormatDay) -> String {
    let date = dayDate(day)
    guard exam.format.count > 1 else { return date }
    return [String(localized: "Day \(day.day)", table: "Exam", comment: "An exam day"), date]
      .joinedFacts()
  }

  private func dayDate(_ day: ExamView.FormatDay) -> String {
    guard let date = day.date else {
      return String(localized: "Date to be confirmed", table: "Exam")
    }

    let dated = PlanDate.text(date, today: PlanDate.today(), weekday: !exam.daysEstimated)
    let text =
      exam.daysEstimated
      ? String(
        localized: "~\(dated)", table: "Plan",
        comment: "An estimated day or month, like '~Nov 20'")
      : dated

    guard
      let time = exam.days.first(where: { $0.date == date })?.startTime.flatMap(examTimeOfDay)
    else {
      return text
    }

    return String(
      localized: "\(text) at \(time)", table: "Exam",
      comment: "[date-and-time] An exam day's date, then the time it starts")
  }

  /// How long the day lasts in words, so it never reads as the hour it starts, and its questions.
  private func facts(_ day: ExamView.FormatDay) -> [String] {
    let questions = day.parts.reduce(0) { $0 + ($1.written ? 0 : $1.questions ?? 0) }
    let length = day.minutes.flatMap { minutes in
      minutes > 0
        ? String(
          localized: "\(studyDuration(minutes: minutes)) long", table: "Exam",
          comment: "[duration] How long an exam day lasts, beside its date and start time")
        : nil
    }
    let count =
      questions > 0
      ? String(
        localized: "\(questions) questions", table: "Exam",
        comment: "[assessment-count] The number of questions in an exam or a mock exam.")
      : nil

    return [length, count].compactMap(\.self)
  }

  /// Each paper on a line of its own, so their names never run together into one sentence.
  private func papers(_ day: ExamView.FormatDay) -> Text {
    var seen = Set<String>()
    let names = day.parts.map(\.name).filter { seen.insert($0).inserted }
    return Text(verbatim: names.joined(separator: "\n"))
  }
}

private struct ExamMapSection: View {
  let map: ExamView.Map

  var body: some View {
    let groups = map.groups
    let showFrequency = setsApart(map.subjects.map { $0.frequency == .high })

    ForEach(Array(groups.enumerated()), id: \.offset) { index, group in
      Section {
        if let name = group.name {
          SectionLabel(Text(name))
            .listRowSeparator(.hidden)
        }

        ForEach(group.subjects) { subject in
          ExamMapSubjectRow(
            subject: subject, showFrequency: showFrequency, hasFrequency: map.hasFrequency)
        }
      } header: {
        if index == 0 {
          SectionTitle(
            Text("What’s on the exam", tableName: "Exam", comment: "The exam's subjects"))
        }
      } footer: {
        if index == groups.count - 1, let source = map.questionsSource {
          SectionFooter {
            QuestionsSourceText(edition: source.edition, url: source.url)
              .tint(.mutedForeground)
          }
        }
      }
    }
  }
}

private struct ExamMapSubjectRow: View {
  let subject: ExamView.Map.Subject
  let showFrequency: Bool
  let hasFrequency: Bool

  var body: some View {
    let showTopicFrequency = setsApart(subject.topics.map { $0.frequency == .high })

    DisclosureGroup {
      ForEach(subject.topics, id: \.name) { topic in
        LabeledContent {
          if let appearances = topic.appearances {
            Text("\(appearances) times", tableName: "Exam", comment: "Times a topic was asked")
              .monospacedDigit()
          } else if showTopicFrequency, topic.frequency == .high {
            FrequencyChip()
          }
        } label: {
          Text(topic.name)
        }
      }

      if hasFrequency,
        showTopicFrequency || subject.topics.contains(where: { $0.appearances != nil })
      {
        Text("From past exams", tableName: "Exam", comment: "Where topic counts come from")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    } label: {
      LabeledContent {
        HStack(spacing: 8) {
          if showFrequency, subject.frequency == .high {
            FrequencyChip()
          }

          weight
        }
      } label: {
        VStack(alignment: .leading, spacing: 4) {
          Text(subject.name)
          let score = subjectScore(
            share: nil, qualifyingParts: subject.qualifyingParts, group: subject.group)
          if !score.isEmpty {
            FactSegments(score)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }
      }
      .monospacedDigit()
    }
  }

  @ViewBuilder private var weight: some View {
    if let questions = subject.questions {
      Text(
        "\(questions) questions", tableName: "Exam",
        comment: "[assessment-count] The number of questions in an exam or a mock exam.")
    } else if let share = subject.share, share > 0 {
      Text(
        "\(share.formatted(.share())) of the exam",
        tableName: "Exam", comment: "A subject's weight")
    }
  }
}

private struct ExamSpeakingSection: View {
  static let place = "exam-speaking"

  let exam: ExamView
  let pinsAction: Bool
  @Binding var openTask: String?

  var body: some View {
    if let paper = exam.speaking {
      SpeakingPaperSection(paper: paper, goalId: exam.goalId, openTask: $openTask)
        .id(Self.place)
    } else if let mock = exam.speakingMock {
      SpeakingMockSection(
        goalId: exam.goalId, mock: mock, paused: exam.speakingMockPaused,
        pinsAction: pinsAction)
    }
  }
}

struct SpeakingMockSection: View {
  let goalId: String
  let mock: ExamView.SpeakingMock
  let paused: Bool
  let pinsAction: Bool

  var body: some View {
    Section {
      Label {
        VStack(alignment: .leading, spacing: 4) {
          mock.name
            .typeStyle(.body.weight(.semibold))
          Group {
            switch mock {
            case .ielts:
              Text(
                "A short speaking test with an examiner. After it, an estimated band for each criterion.",
                tableName: "Exam", comment: "What the IELTS speaking mock is")
            case .toefl:
              Text(
                "Repeat sentences, then a short interview with an examiner. After it, an estimated band from 1 to 6 for each criterion.",
                tableName: "Exam", comment: "What the TOEFL speaking mock is")
            }
          }
          .foregroundStyle(.mutedForeground)
        }
      } icon: {
        Image(systemName: "mic")
          .accessibilityHidden(true)
      }
      .id(ExamSpeakingSection.place)

      if paused {
        Label {
          VStack(alignment: .leading, spacing: 2) {
            Text("Calls are paused", tableName: "Exam", comment: "Live calls are paused")
            Text(
              "It’s the same for everyone right now. Try again later.", tableName: "Exam",
              comment: "Why calls are paused"
            )
            .foregroundStyle(.mutedForeground)
          }
        } icon: {
          Image(systemName: "phone.down")
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .noticeCard()
      } else if !pinsAction {
        ExamSpeakingMockAction(goalId: goalId)
          .buttonStyle(.outline)
      }
    }
  }
}

extension ExamView.SpeakingMock {
  fileprivate var name: Text {
    switch self {
    case .ielts:
      Text("IELTS speaking mock", tableName: "Exam", comment: "A speaking mock's name")
    case .toefl:
      Text("TOEFL speaking mock", tableName: "Exam", comment: "A speaking mock's name")
    }
  }
}

/// The section above names the mock, so its start is the verb alone, in the bar or under it.
private struct ExamSpeakingMockAction: View {
  @Environment(AppRouter.self) private var router
  let goalId: String

  var body: some View {
    Button {
      router.open(.call(.speakingMock(goalId: goalId)))
    } label: {
      Text("Start", tableName: "Exam", comment: "[start-button] Starts the speaking mock exam")
    }
  }
}

private struct ExamScoringSheet: View {
  static let title = Text(
    "How the score works", tableName: "Exam", comment: "The exam's scoring")

  let exam: ExamView

  static func has(_ exam: ExamView) -> Bool {
    exam.scoring.rule != nil || exam.scoring.noticeScale != nil || exam.passMarks != nil
  }

  var body: some View {
    DetailsSheet(title: Self.title) {
      Section {
        sheetRows
      }
    }
  }

  @ViewBuilder
  private var sheetRows: some View {
    if let rule = scoringRule {
      NoteRow(Text(rule.title), systemImage: "scalemass") {
        Text(rule.rule)
        if let calibration = exam.calibration,
          calibration.sure.answered + calibration.unsure.answered > 0
        {
          Text(
            "In your mock exams: \(calibration.sure.right) of \(calibration.sure.answered) right when sure, \(calibration.unsure.right) of \(calibration.unsure.answered) right when not sure.",
            tableName: "Exam"
          )
          .foregroundStyle(Color(.foreground))
          if calibration.advice == .blankUnsure {
            Text(
              "When you’re not sure, leave it blank: those answers cost more than they earn.",
              tableName: "Exam")
          } else if calibration.advice == .keepAnswering {
            Text(
              "When you’re not sure, still answer: those answers earn points.",
              tableName: "Exam")
          }
        }
      }
    }

    if let scale = exam.scoring.noticeScale {
      NoteRow(
        scale.name.map {
          Text("Scored on the \($0) scale", tableName: "Exam", comment: "Notice scale")
        } ?? Text("Scored on its own scale", tableName: "Exam", comment: "Notice scale"),
        systemImage: "gauge.with.dots.needle.33percent"
      ) {
        Text(
          "From \(MockLabels.number(scale.min)) to \(MockLabels.number(scale.max)).",
          tableName: "Exam", comment: "The scale's range")
        if let pass = scale.passScore {
          Text(
            "To pass: \(MockLabels.number(pass)) or more.", tableName: "Exam",
            comment: "The pass score")
        }
      }
    }

    if let passMarks = exam.passMarks {
      NoteRow(
        Text("To pass", tableName: "Exam", comment: "What it takes to pass"),
        systemImage: "flag"
      ) {
        ForEach(passMarks.texts, id: \.self) { text in
          Text(text)
        }
      }
    }
  }

  private var scoringRule: (title: String, rule: String)? {
    let penalty = exam.scoring.wrongPenalty

    switch exam.scoring.rule {
    case .net:
      let breakEven = penalty / (1 + penalty)
      return (
        wrongAnswerCost(penalty),
        String(
          localized:
            "Answer only when you’re more than \(breakEven.formatted(.share())) sure.",
          table: "Exam", comment: "When answering pays")
      )
    case .irt:
      return (
        String(localized: "Easy questions count more", table: "Exam"),
        String(
          localized:
            "Missing an easy question costs more than missing a hard one, so solve the easy ones first.",
          table: "Exam", comment: "IRT advice")
      )
    case .raw:
      return (
        String(
          localized: "Each right answer counts one point", table: "Exam", comment: "Raw scoring"),
        String(localized: "Answer every question.", table: "Exam", comment: "Raw advice")
      )
    case nil:
      return nil
    }
  }
}

/// Main's `ExamSubjects` row, drawn like the Plan's subject rows: the name, then a short meter and
/// its share. A hue here would key nothing, since every bar is the same measure. They stack at
/// accessibility sizes.
private struct ExamAreaRow: View {
  let name: String
  let share: Double

  var body: some View {
    StatRow(title: Text(name), value: share.formatted(.percent.locale(.appLanguage))) {
      EmptyView()
    } drawing: {
      StatRowMeter(share: min(max(share, 0), 1), color: .success)
    }
  }
}

/// The exam page's parts in its list. The same ids in either order, so a part keeps its identity as
/// the mocks' pane comes and goes.
private enum ExamPart: Hashable {
  case moment
  case mocks
  case map
  case speaking
  case subjects
  case about

  /// Main's: the map and speaking stay in the page's column, before what its aside holds.
  static func order(isBeside: Bool) -> [ExamPart] {
    isBeside
      ? [.moment, .mocks, .map, .speaking] : [.moment, .mocks, .map, .speaking, .subjects, .about]
  }
}

func wrongAnswerCost(_ penalty: Double) -> String {
  penalty == 1
    ? String(
      localized: "A wrong answer cancels a right one", table: "Exam", comment: "Net scoring")
    : String(
      localized:
        "A wrong answer costs \(penalty.formatted(.share(digits: 2))) of a right one",
      table: "Exam", comment: "Net scoring with a partial penalty")
}
