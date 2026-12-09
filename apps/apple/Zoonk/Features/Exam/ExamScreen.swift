import SwiftUI

/// How ready the learner is lives on the Plan, so it isn't repeated here.
struct ExamScreen: View {
  @Environment(ExamStore.self) private var store
  var opensAtSpeaking = false

  var body: some View {
    ShownGoalPage { goal in
      ExamContent(
        exam: store.exam(goalId: goal.id), options: store.mockOptions(goalId: goal.id),
        opensAtSpeaking: opensAtSpeaking)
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
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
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
          "Your exam's areas, how ready you are for each, and its mock exams.", tableName: "Exam",
          comment: "What the exam page shows, for a goal that isn't an exam")
      }
      .lonePage()
    case .failed:
      PageLoadFailure {
        Label {
          Text("Your exam didn't load", tableName: "Exam", comment: "Loading the exam failed")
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
  @Environment(AppRouter.self) private var router
  let exam: ExamView
  let options: MockOptions?
  var opensAtSpeaking = false
  /// Above the split: folding iPhone Duo recreates its panes, and the result form and the speaking
  /// mock's start are in one.
  @State private var result = ExamResultForm()
  @State private var callStart = CallStart()
  @State private var speakingStart = SpeakingPaperStart()
  @State private var dateChange = VisitRequest<Bool>()
  /// False when the result didn't save, while the learner is on the page.
  @State private var resultSave = VisitRequest<Bool>()
  @State private var checklist: Set<ExamView.ChecklistItem> = []
  @State private var isReporting = false
  /// Opened at its Speaking section, the page lands there once, not again on coming back to it.
  @State private var landedAtSpeaking = false

  var body: some View {
    // A refused start's notice follows the limit's clock: once the limit opens, the bar offers the
    // start alone again.
    OpeningClock(availableAt: speakingLimit?.availableAt) { now in
      panes
        .bottomBar(note: speakingMockNote(at: now)) {
          bar(at: now)
        }
    }
    .onDisappear {
      callStart.leave()
      speakingStart.leave()
      dateChange.leave()
      resultSave.leave()
    }
    .barTitleAfterHero(exam.examName)
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        Menu {
          Button {
            isReporting = true
          } label: {
            Label {
              Text(
                "Report a problem", tableName: "Exam",
                comment: "Opens the feedback form about the exam page")
            } icon: {
              Image(systemName: "flag")
            }
          }
        } label: {
          Label {
            Text("Exam options", tableName: "Exam", comment: "Spoken label of the exam's … menu")
          } icon: {
            Image(systemName: "ellipsis")
          }
        }
      }
    }
    .feedbackSheet(
      isPresented: $isReporting, context: FeedbackContext(screen: "exam"), isReport: true)
  }

  /// Main's wide page: the countdown over the mocks, the map and speaking, with the subjects and the
  /// exam's rows beside.
  /// The page's list keeps its sections as that pane comes and goes, so the date note's sheet stays
  /// open through a rotation, a resize or a fold.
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
            case .map: map
            case .speaking:
              ExamSpeakingSection(
                exam: exam, callStart: callStart, paperStart: speakingStart,
                pinsAction: pinsSpeakingAction)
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
  private func bar(at now: Date) -> some View {
    if let options, options.offersMock, !exam.isLastDays {
      Button {
        if let running = options.running {
          router.open(.mock(blockId: running.id))
        } else {
          router.open(.mockChooser)
        }
      } label: {
        if options.running != nil {
          Text("Continue", tableName: "Exam", comment: "A running mock")
        } else if exam.nextMock != nil {
          Text(
            "Take an extra mock", tableName: "Exam",
            comment:
              "Opens the mock exam chooser, from the exam page, when the plan already has a mock exam coming."
          )
        } else {
          Text("Take a mock exam", tableName: "Exam")
        }
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    } else if pinsSpeakingAction {
      if let limit = speakingLimit, !limit.isOpen(at: now) {
        LimitWayOn(limit: limit)
          .buttonStyle(.outline)
      }

      ExamSpeakingMockAction(goalId: exam.goalId, start: callStart, label: startSpeakingMock)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    }
  }

  @ViewBuilder
  private var moment: some View {
    ExamHero(exam: exam, change: dateChange)
    ExamMomentSection(moment: exam.moment, checked: $checklist) {}

    if exam.takesResult {
      ExamResultSection(exam: exam, form: $result, saving: resultSave)
    }
  }

  private var pinsSpeakingAction: Bool {
    exam.speakingMock != nil && !exam.speakingMockPaused
      && (exam.isLastDays || options?.offersMock == false)
  }

  /// The limit a start from the bar ran into.
  private var speakingLimit: HelpLimit? {
    guard pinsSpeakingAction, case .limit(let limit) = callStart.refusal else {
      return nil
    }

    return limit
  }

  /// A start from the bar says how it ended over the bar, where the learner tapped.
  private func speakingMockNote(at now: Date) -> BarNote? {
    guard pinsSpeakingAction, let refusal = callStart.refusal else {
      return nil
    }

    guard case .limit(let limit) = refusal else {
      return BarNote(speakingMockFailure)
    }

    return limit.isOpen(at: now) ? nil : BarNote(limit.sentence(.callTime, now: now))
  }

  /// An exam with no format shows what's on it after the mocks, as main's page does.
  @ViewBuilder
  private var map: some View {
    if exam.format.isEmpty, let map = exam.map, !map.subjects.isEmpty {
      ExamMapSection(map: map)
    }
  }

  /// Main's aside: from the day before on the mocks as one row, then the format and the scoring as
  /// rows that open a sheet.
  @ViewBuilder
  private var about: some View {
    let offersMock = options?.offersMock == true && exam.runningMocks.isEmpty
    let mocksRow = exam.isLastDays && (MockColumns.has(exam) || offersMock)
    let formatRow = !exam.format.isEmpty && !exam.isLastDays

    if mocksRow || formatRow || ExamScoringRow.has(exam) {
      Section {
        if mocksRow {
          ExamMocksRow(exam: exam, offersMock: offersMock)
        }

        if formatRow {
          ExamFormatRow(exam: exam)
        }

        ExamScoringRow(exam: exam)
      }
    }
  }
}

private struct ExamHero: View {
  @Environment(PlanStore.self) private var plan
  let exam: ExamView
  let change: VisitRequest<Bool>

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 24) {
        PageHeader(exam.examName)
        ExamDays(exam: exam)
      }
      .listRowSeparator(.hidden)

    }

    if !exam.isLastDays, let noticeDay = exam.noticeDay, studyDate(noticeDay.date) != nil {
      Section {
        VStack(alignment: .leading, spacing: 8) {
          let day = PlanDate.longDay(noticeDay.date, today: PlanDate.today())
          if noticeDay.estimated {
            Text(
              "Based on past exams, the likely date is \(day). Use it as your exam date?",
              tableName: "Exam", comment: "An estimated date and what adopting it changes")
          } else {
            Text("The official exam date is \(day). Use it?", tableName: "Exam")
          }
          if change.outcome == false {
            FailureLine(
              message: LocalizedStringResource(
                "That didn't go through. Try again in a moment.", table: "Exam",
                comment: "Changing the date failed"))
          }
          Button {
            useDate(noticeDay.date)
          } label: {
            Text("Use this date", tableName: "Exam", comment: "Moves the plan to the notice's day")
          }
          .buttonStyle(.outline)
          .disabled(change.isRunning)
        }
      }
    }

    noSittingSection
  }

  @ViewBuilder
  private var noSittingSection: some View {
    if !exam.isLastDays, exam.noticeDay == nil, let noSitting = exam.noSitting {
      let month = PlanDate.longText(noSitting.month, month: true)
      Section {
        VStack(alignment: .leading, spacing: 4) {
          Text(
            "No exam date in \(month)", tableName: "Exam",
            comment:
              "An exam with no sitting in the learner's month; the argument is a month like 'May'"
          )
          .typeStyle(.body.weight(.semibold))
          Group {
            if noSitting.closest.count == 1 {
              Text(
                "Your plan keeps your date unless you switch to the closest one.",
                tableName: "Exam", comment: "One closest sitting to pick")
            } else {
              Text(
                "Your plan keeps your date unless you switch to one of the closest.",
                tableName: "Exam", comment: "The closest sittings to pick from")
            }
          }
          .foregroundStyle(.mutedForeground)
        }

        ForEach(noSitting.closest, id: \.self) { closest in
          if studyDate(closest) != nil {
            Button {
              useDate(closest)
            } label: {
              Text(
                "Use \(PlanDate.format(closest, .sentence, today: PlanDate.today()))",
                tableName: "Exam",
                comment:
                  "[date-button] Moves the plan to one of the closest sittings; the argument is its date, like 'May 5, 2027'"
              )
            }
            .disabled(change.isRunning)
          }
        }

        if change.outcome == false {
          FailureLine(
            message: LocalizedStringResource(
              "That didn't go through. Try again in a moment.", table: "Exam",
              comment: "Changing the date failed"))
        }
      }
    }
  }

  private func useDate(_ date: String) {
    change.run { [plan, goalId = exam.goalId] in
      switch await plan.change(goalId: goalId, edits: [.targetDate(date)]) {
      case .done(.applied), .done(.saved), .done(.undone), .done(.unchanged): return true
      case .done(.invalid), .failed: return false
      case .obsolete: return nil
      }
    }
  }
}

/// Main's `Days` in the exam's hero: how many days are left, large, beside a leaf for each exam
/// day; the day before and on the day, that day's leaf ringed with "Tomorrow" or "Today"; an exam
/// known only by its month writes the month.
private struct ExamDays: View {
  let exam: ExamView

  var body: some View {
    let days = exam.days.filter { studyDate($0.date) != nil }

    if exam.namedMonth {
      VStack(alignment: .leading, spacing: 24) {
        if !days.isEmpty {
          FactSegments(days.map { monthText($0.date) })
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }

        countdown
        ExamDateTag(exam: exam)
      }
    } else if exam.stage == .dayBefore || exam.stage == .examDay, !exam.daysEstimated,
      let coming = comingDay(days)
    {
      comingDayView(coming.day, index: coming.index, count: days.count)
    } else if !days.isEmpty {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .top, spacing: 16) {
          countdown
            .fixedSize()
            .frame(maxWidth: .infinity, alignment: .leading)
          taggedLeaves(days)
        }

        VStack(alignment: .leading, spacing: 24) {
          countdown
          taggedLeaves(days)
        }
      }
    }
  }

  @ViewBuilder
  private var countdown: some View {
    if let days = exam.daysLeft, days > 0 {
      let text = daysLeftText(days, estimated: exam.daysEstimated)

      BigQuantity(text.shown, style: .examCountdown)
        .accessibilityLabel(Text(verbatim: text.spoken))
    }
  }

  private func leaves(_ days: [ExamView.Day]) -> some View {
    HStack(alignment: .top, spacing: 8) {
      ForEach(Array(days.enumerated()), id: \.element.date) { index, day in
        VStack(spacing: 8) {
          DateLeaf(isoDate: day.date, today: PlanDate.today())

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

  /// Main's leaves column: the tag saying the days are estimated sits right under them.
  private func taggedLeaves(_ days: [ExamView.Day]) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      leaves(days)
      ExamDateTag(exam: exam)
    }
  }

  private func comingDay(_ days: [ExamView.Day]) -> (day: ExamView.Day, index: Int)? {
    let today = PlanDate.today()
    guard let index = days.firstIndex(where: { $0.date >= today }) else { return nil }
    return (days[index], index)
  }

  private func comingDayView(_ day: ExamView.Day, index: Int, count: Int) -> some View {
    let facts = [day.startTime.flatMap(examTimeOfDay), dayName(index, count: count)]
      .compactMap(\.self)

    return HStack(spacing: 24) {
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

extension TypeStyle {
  fileprivate static let examCountdown = TypeStyle(
    size: 60, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true,
    lineHeight: 1)
}

/// Main's `DateTag`: a small tag after the facts that opens one sentence on where the dates come
/// from while they aren't set.
private struct ExamDateTag: View {
  @State private var isOpen = false
  let exam: ExamView

  var body: some View {
    if let tag {
      Button {
        isOpen = true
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
      .sheet(isPresented: $isOpen) {
        NavigationStack {
          Text(tag.text)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .padding()
            .navigationTitle(tag.label)
            .toolbarTitleDisplayMode(.inline)
            .sheetClose { isOpen = false }
        }
        .presentationDetents([.fraction(0.3), .medium])
        .zoonkSheet()
      }
    }
  }

  private var tag: (label: String, text: String)? {
    if exam.noticeDay != nil || exam.noSitting != nil {
      return nil
    }

    if exam.namedMonth {
      return (
        String(localized: "Day not set yet", table: "Exam"),
        String(localized: "We'll tell you the day once it's set.", table: "Exam")
      )
    }

    return exam.daysEstimated
      ? (
        String(
          localized: "Estimated dates", table: "Exam", comment: "Tag after estimated exam dates"),
        String(
          localized: "The official dates aren't out yet. We'll tell you when they are.",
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

  private var parsedScore: Double? {
    Double(form.score.replacingOccurrences(of: ",", with: "."))
  }

  private var savedLine: String? {
    guard form.saved || exam.result != nil else {
      return nil
    }

    if let value = exam.result?.score, !form.saved || parsedScore == nil {
      return String(
        localized: "Result saved: \(MockLabels.number(value)). Thank you for telling us.",
        table: "Exam", comment: "A reported result")
    }

    if form.saved, let parsedScore {
      return String(
        localized: "Result saved: \(MockLabels.number(parsedScore)). Thank you for telling us.",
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

      TextField(text: $form.score, prompt: scoreLabel.fieldPrompt()) {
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
        TextField(text: $form.maxScore, prompt: outOf.fieldPrompt()) { outOf }
          .keyboardType(.decimalPad)
          .focused($focusedField, equals: .maxScore)
      }

      Picker(selection: $form.passed) {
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
            "That didn't go through. Try again in a moment.", table: "Exam",
            comment: "Saving the result failed"))
      }

      BusyButton(isBusy: saving.isRunning, action: save) {
        Text("Save my result", tableName: "Exam", comment: "Saves the official result")
      }
      .buttonStyle(.outline)
      .disabled(!saving.isRunning && parsedScore == nil && form.passed == .unknown)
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
      maxScore: scale == "points"
        ? Double(form.maxScore.replacingOccurrences(of: ",", with: ".")) : nil,
      passed: form.passed == .unknown ? nil : form.passed == .yes,
      scale: parsedScore == nil ? nil : scale,
      score: parsedScore)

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

      form.saved = true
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
  }

  var score = ""
  var maxScore = ""
  var passed = Passed.unknown
  /// Describes the data, so it stays on the next visit.
  var saved = false
}

/// Main's `MockColumns`: the mocks as columns, up to the exam's flag, until the day before.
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
            if exam.scoring.method == .net {
              Text("Score", tableName: "Exam", comment: "What a mock's column measures")
            } else {
              Text(
                "Right answers", tableName: "Exam",
                comment: "[accuracy-rate] What a mock's column measures")
            }
          }
        }
      }
    }
  }
}

extension ExamView {
  /// The day before, exam day and after it.
  fileprivate var isLastDays: Bool {
    stage == .dayBefore || stage == .examDay || stage == .afterExam
  }
}

/// Main's `ExamSubjects`: each subject's latest share right as a short meter, and the share.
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
      }
    }
  }
}

/// From the day before on, the mocks wait in one row; a column or the chooser opens once the sheet
/// is down.
private struct ExamMocksRow: View {
  @Environment(AppRouter.self) private var router
  let exam: ExamView
  let offersMock: Bool

  @State private var isOpen = false
  @State private var pending: AppRoute?

  var body: some View {
    ExamSheetRow(
      title: Text("Mock exams", tableName: "Exam", comment: "The exam's mocks"),
      systemImage: "timer",
      trailing: exam.mocks.isEmpty
        ? nil
        : Text(
          "\(exam.mocks.count) taken", tableName: "Exam",
          comment: "[mock-exam-count] How many mock exams the learner took, after “Mock exams”"),
      isOpen: $isOpen,
      onDismiss: openPending
    ) {
      Section {
        if MockColumns.has(exam) {
          MockColumns(exam: exam) { leave(to: $0) }
            .padding(.vertical, 4)
        }

        if offersMock {
          Button {
            leave(to: .mockChooser)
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

  private func leave(to route: AppRoute) {
    pending = route
    isOpen = false
  }

  private func openPending() {
    if let route = pending {
      pending = nil
      router.open(route)
    }
  }
}

private struct ExamFormatRow: View {
  let exam: ExamView
  @State private var isOpen = false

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
      isOpen: $isOpen
    ) {
      ExamFormatSection(exam: exam)
    }
  }
}

private struct ExamFormatSection: View {
  let exam: ExamView

  var body: some View {
    Section {
      ForEach(exam.format, id: \.day) { day in
        ListRow(
          Text("Day \(day.day)", tableName: "Exam", comment: "An exam day"),
          description: parts(day),
          descriptionFacts: dayFacts(day)
        ) {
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

  private func dayFacts(_ day: ExamView.FormatDay) -> [String] {
    let date =
      day.date.map {
        PlanDate.text($0, today: PlanDate.today(), weekday: !exam.daysEstimated)
      } ?? String(localized: "Date to be confirmed", table: "Exam")
    guard let minutes = day.minutes, minutes > 0 else { return [date] }
    return [date, MockLabels.duration(minutes: minutes)]
  }

  private func parts(_ day: ExamView.FormatDay) -> Text {
    let names = day.parts.map(\.name).formatted(.list(type: .and))
    let questions = day.parts.reduce(0) { $0 + ($1.written ? 0 : $1.questions ?? 0) }

    guard questions > 0 else {
      return Text(verbatim: names)
    }

    let count = Text(
      "\(questions) questions", tableName: "Exam",
      comment: "[assessment-count] The number of questions in an exam or a mock exam.")
    return Text(
      "\(names)\u{00A0}· \(count)", tableName: "Exam",
      comment: "An exam day's parts, then how many questions they have")
  }
}

/// Main's `ExamMapSection`, for an exam with no format: its subjects under the notice's groups, each
/// opening to its topics, with "Asked a lot" only where it sets some apart, and where the question
/// counts come from.
private struct ExamMapSection: View {
  let map: ExamView.Map

  var body: some View {
    let groups = map.groups
    let showFrequency = setsApart(map.subjects.map { $0.frequency == "high" })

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
            Text("What's on the exam", tableName: "Exam", comment: "The exam's subjects"))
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
    let showTopicFrequency = setsApart(subject.topics.map { $0.frequency == "high" })

    DisclosureGroup {
      ForEach(subject.topics, id: \.name) { topic in
        LabeledContent {
          if let appearances = topic.appearances {
            Text("\(appearances) times", tableName: "Exam", comment: "Times a topic was asked")
              .monospacedDigit()
          } else if showTopicFrequency, topic.frequency == "high" {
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
          if showFrequency, subject.frequency == "high" {
            FrequencyChip()
          }

          weight
        }
      } label: {
        Text(subject.name)
      }
      .monospacedDigit()
    }
  }

  @ViewBuilder private var weight: some View {
    if let questions = subject.questions {
      Text(
        "\(questions) questions", tableName: "Exam",
        comment: "[assessment-count] The number of questions in an exam or a mock exam.")
    } else if let share = subject.share {
      Text(
        "\(share.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))) of the exam",
        tableName: "Exam", comment: "A subject's weight")
    }
  }
}

/// Main's speaking on the exam page: the speaking paper's tasks in place, or the speaking mock.
private struct ExamSpeakingSection: View {
  static let place = "exam-speaking"

  @Environment(ExamStore.self) private var store
  let exam: ExamView
  let callStart: CallStart
  let paperStart: SpeakingPaperStart
  let pinsAction: Bool

  var body: some View {
    if let paper = exam.speaking {
      SpeakingPaperSection(paper: paper, goalId: exam.goalId, start: paperStart) {
        [store, goalId = exam.goalId] in
        await store.speakingRefused(goalId: goalId)
      }
      .id(Self.place)
    } else if let mock = exam.speakingMock {
      SpeakingMockSection(
        goalId: exam.goalId, mock: mock, paused: exam.speakingMockPaused, start: callStart,
        pinsAction: pinsAction)
    }
  }
}

/// Start opens its call; a learner's tap writes it if it isn't written yet.
private struct SpeakingMockSection: View {
  let goalId: String
  let mock: ExamView.SpeakingMock
  let paused: Bool
  let start: CallStart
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
              "It's the same for everyone right now. Try again later.", tableName: "Exam",
              comment: "Why calls are paused"
            )
            .foregroundStyle(.mutedForeground)
          }
        } icon: {
          Image(systemName: "phone.down")
        }
      } else if start.isWriting {
        WritingWait(
          title: Text(
            "Writing your mock", tableName: "Exam", comment: "A speaking mock is being written"),
          hint: Text(
            "Your mock opens as soon as it's ready.", tableName: "Exam",
            comment: "A speaking mock opens by itself once it's written"))
      } else if !pinsAction {
        ExamSpeakingMockAction(
          goalId: goalId, start: start,
          label: startSpeakingMock
        )
        .buttonStyle(.outline)

        switch start.refusal {
        case .limit(let limit):
          LimitNotice(limit: limit, kind: .callTime)
            .announcesAlert(limit.words(.callTime).said)
        case nil:
          EmptyView()
        case .some:
          FailureLine(message: speakingMockFailure)
        }
      }
    }
  }
}

private let speakingMockFailure = LocalizedStringResource(
  "The mock didn't start. Try again in a moment.", table: "Exam",
  comment: "Starting the speaking mock failed")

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
private var startSpeakingMock: Text {
  Text("Start", tableName: "Exam", comment: "[start-button] Starts the speaking mock exam")
}

private struct ExamSpeakingMockAction: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(AppRouter.self) private var router

  let goalId: String
  let start: CallStart
  let label: Text

  var body: some View {
    BusyButton(isBusy: start.isStarting || start.isWriting) {
      start.start(
        .LanguageConversationStartInputSpeakingMock(.init(goalId: goalId, kind: .speakingMock)),
        voice: voice
      ) {
        router.open(.conversation(conversationId: $0))
      }
    } label: {
      label
    }
  }
}

/// Main's scoring row: titled by the rule, else "How the score works"; the rule, the scale and
/// what it takes to pass open in its sheet.
private struct ExamScoringRow: View {
  let exam: ExamView
  @State private var isOpen = false

  static func has(_ exam: ExamView) -> Bool {
    exam.scoring.rule != nil || exam.scoring.noticeScale != nil || exam.passMarks != nil
  }

  var body: some View {
    if Self.has(exam) {
      ExamSheetRow(
        title: scoringRule.map { Text($0.title) }
          ?? Text("How the score works", tableName: "Exam", comment: "The exam's scoring"),
        systemImage: "scalemass", isOpen: $isOpen
      ) {
        Section {
          sheetRows
        }
      }
    }
  }

  @ViewBuilder
  private var sheetRows: some View {
    let rule = scoringRule

    Group {
      if let rule {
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
                "When you're not sure, leave it blank: those answers cost more than they earn.",
                tableName: "Exam")
            } else if calibration.advice == .keepAnswering {
              Text(
                "When you're not sure, still answer: those answers earn points.",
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
  }

  private var scoringRule: (title: String, rule: String)? {
    let penalty = exam.scoring.wrongPenalty

    switch exam.scoring.rule {
    case .net:
      let breakEven = penalty / (1 + penalty)
      return (
        penalty == 1
          ? String(
            localized: "A wrong answer cancels a right one", table: "Exam", comment: "Net scoring")
          : String(
            localized:
              "A wrong answer costs \(penalty.formatted(.percent.precision(.fractionLength(0...1)).locale(.appLanguage))) of a right one",
            table: "Exam", comment: "Net scoring with a partial penalty"),
        String(
          localized:
            "Answer only when you're more than \(breakEven.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))) sure.",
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

/// The exam page's parts in its list. The same ids in either order, so a part keeps its identity,
/// and its open sheet, as the mocks' pane comes and goes.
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
