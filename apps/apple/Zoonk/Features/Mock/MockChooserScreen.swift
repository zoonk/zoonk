import SwiftUI

struct MockChooserScreen: View {
  @Environment(ExamStore.self) private var exam

  var body: some View {
    ShownGoalPage { goal in
      MockChooserContent(goalId: goal.id, options: exam.mockOptions(goalId: goal.id))
    }
    .barTitleAfterHero(String(localized: "Mock exams", table: "Mock"))
  }
}

private struct MockChooserContent: View {
  @Environment(AppRouter.self) private var router
  let goalId: String
  let options: Resource<MockOptions>

  var body: some View {
    content
      .loads(options)
      .onAppear {
        if options.state.hasContent { options.invalidate() }
      }
      .onChange(of: options.freshState) {
        followDestination()
      }
  }

  private func followDestination() {
    switch options.freshState {
    case .empty, .failed(.notFound):
      if isChooserShown { router.showRoot(of: .today) }
    case .loaded(let view):
      if let running = view.running {
        leave(for: .mock(blockId: running.id))
      } else if view.options.isEmpty {
        leave(for: .exam())
      }
    default:
      break
    }
  }

  private var isChooserShown: Bool {
    router.shown.page == .place(.mockExam, []) && router.tasks.isEmpty && router.sheet == nil
  }

  private func leave(for route: AppRoute) {
    guard isChooserShown else { return }

    // A redirect leaves no chooser to reopen when the learner goes back.
    if router.selectedTab != .mockExam {
      router.path(for: router.selectedTab).wrappedValue.removeLast()
    } else if route.presentation == .task {
      router.showRoot(of: .exam)
    }
    router.open(route)
  }

  @ViewBuilder
  private var content: some View {
    switch options.state {
    case .idle, .loading:
      PageLoading()
    case .empty, .failed(.notFound):
      StateMessage {
        Label {
          Text("No mock exams for this goal", tableName: "Mock", comment: "Not an exam goal")
        } icon: {
          Image(systemName: "timer")
        }
      } description: {
        Text("Mock exam, timed like the real one", tableName: "Mock", comment: "What mocks are")
      }
      .lonePage()
    case .failed:
      PageLoadFailure {
        Label {
          Text("Mock exams didn’t load", tableName: "Mock", comment: "Loading failed")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await options.refresh()
      }
    case .loaded(let view):
      MockChooser(goalId: goalId, view: view, readAgain: options.refresh) { id in
        leave(for: .mock(blockId: id))
      }
      .id(goalId)
    }
  }
}

private enum ChooserStatus: Equatable {
  case choosing
  case failed
  case plusRequired
  case refused(HelpLimit)
  case writingLimitReached(returnsOn: String)
  case needsChoice(choiceGroups: [String])
}

private struct MockChooser: View {
  @Environment(ExamStore.self) private var exam
  @Environment(AppRouter.self) private var router
  @State private var picked: String?
  @State private var starting = VisitRequest<ChooserStatus>()

  private var status: ChooserStatus {
    get { starting.outcome ?? .choosing }
    nonmutating set { starting.outcome = newValue }
  }
  private var busy: Bool { starting.isRunning }

  let goalId: String
  let view: MockOptions
  let readAgain: () async -> Void
  let onStarted: (String) -> Void

  private var isOpen: Bool { view.access == .open }
  private var pickedChoice: [String]? { pickedOption.flatMap(pendingChoice) }
  private var severalDays: Bool { view.options.filter { $0.kind == .full }.count > 1 }
  private var pickedOption: MockOption? {
    view.options.first { $0.id == picked }
  }

  private var isPreparing: Bool {
    if case .refused = status { return false }
    guard let requested = view.requested, let pickedOption, !isBlocked(pickedOption)
    else { return false }
    return requested.status == .preparing && requested.shape == pickedOption.shape
  }

  var body: some View {
    PaneBeside(isAvailable: view.lastMock != nil, paneEdge: .trailing) {
      ZoonkList {
        lastMockSection
      }
    } content: { isBeside in
      ZoonkList {
        intro
        choices
        if !isBeside {
          lastMockSection
        }
      }
      .bottomBar(note: barNote) { startAction }
      .lonePage(!isBeside)
    }
    .task(id: isPreparing) {
      await readAgainWhilePreparing()
    }
    .clearsRefusal {
      if case .refused = status { status = .choosing }
    }
    .onVisitEnd {
      starting.leave()
    }
  }

  private func readAgainWhilePreparing() async {
    while isPreparing {
      do {
        try await Task.sleep(for: .seconds(15))
      } catch {
        return
      }

      await readAgain()
    }
  }

  @ViewBuilder
  private var intro: some View {
    Section {
      PageHeader(LocalizedStringResource("Mock exams", table: "Mock"))
    }

    if let running = view.running {
      Section {
        Button {
          onStarted(running.id)
        } label: {
          Label {
            VStack(alignment: .leading, spacing: 2) {
              Text("Continue your mock exam", tableName: "Mock", comment: "A running mock")
            }
          } icon: {
            KindDot(kind: .mock)
          }
        }
        .foregroundStyle(.primary)
      }
    }
  }

  /// An exam of several tests (an objective one in the morning, a written one in the afternoon).
  private var tests: Int { severalDays ? 0 : MockLabels.examTests(view.options) }

  /// The exam, or each of its tests and all of them, then one subject at a time.
  private func leads(_ option: MockOption) -> Bool {
    option.kind != .area
  }

  @ViewBuilder
  private var choices: some View {
    let examOptions = view.options.filter(leads)
    let rest = view.options.filter { !leads($0) }

    Section {
      tiles(examOptions, spansLast: true)
    } header: {
      if tests > 1 {
        SectionTitle(
          Text(
            "Your exam has \(tests) tests", tableName: "Mock",
            comment: "Over the mock exams of an exam held as several tests"))
      } else if !rest.isEmpty {
        SectionTitle(
          Text("The exam", tableName: "Mock", comment: "Mock exams of a whole exam or exam day"))
      }
    }

    if !rest.isEmpty {
      Section {
        tiles(rest)
      } header: {
        SectionTitle(Text("One subject", tableName: "Mock", comment: "Mocks of one subject"))
      }
    }
  }

  @ViewBuilder
  private var lastMockSection: some View {
    if let last = view.lastMock {
      Section {
        MockSummaryRow(mock: last)
      } header: {
        SectionTitle(
          Text("Your last mock exam", tableName: "Mock", comment: "The latest mock taken"))
      }
    }
  }

  /// A free learner sees the same page, and Start shows the gate in its place (main's chooser).
  @ViewBuilder
  private var startAction: some View {
    if isGated {
      SubscribeButton()
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    } else if case .refused(let limit) = status {
      LimitWayOn(limit: limit)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    } else if let pickedChoice {
      Button {
        router.showRoot(of: .today)
      } label: {
        Text(WritingLabels.choiceAction(pickedChoice))
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    } else if isPreparing {
      Button {
        router.showRoot(of: .today)
      } label: {
        Text(MockPreparing.keepStudying)
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    } else {
      BusyButton(isBusy: busy) {
        if isOpen {
          start()
        } else {
          status = .plusRequired
        }
      } label: {
        startLabel
      }
      .buttonStyle(.mainAction)
      .disabled(pickedOption.map(isBlocked) ?? true)
      .keyboardShortcut(.defaultAction)
    }
  }

  /// Start was pressed on a locked page, and it's still locked: a subscription bought meanwhile
  /// brings Start back.
  private var isGated: Bool { status == .plusRequired && !isOpen }

  private var barNote: BarNote? {
    if isGated {
      return BarNote(
        String(localized: "Mock exams need a subscription", table: "Mock"), tone: .status)
    }

    if case .refused(let limit) = status {
      return BarNote(limit.sentence(), tone: .status)
    }

    if let pickedOption, let returnsOn = gradingReturns(pickedOption) {
      return BarNote(WritingLabels.gradingReturns(returnsOn), tone: .status)
    }

    if isPreparing {
      return BarNote {
        MockPreparingNote(
          title: MockPreparing.chooserTitle, goalID: goalId, surface: "mockChooser",
          read: { [exam, goalId] in await exam.mockWriting(goalId: goalId) },
          written: { [readAgain] in
            await readAgain()
            return true
          }
        )
        .id(pickedOption?.id)
      }
    }

    if let failure {
      return BarNote(failure)
    }

    return pickedOption.map { BarNote(figure: MockLabels.size($0)) }
  }

  /// The exam choices an option's written test waits for, from the options or a refused start.
  private func pendingChoice(_ option: MockOption) -> [String]? {
    if let groups = option.pendingChoice { return groups }
    if case .needsChoice(let groups) = status, option.hasWrittenTest { return groups }
    return nil
  }

  /// When a written test's gradings come back, once today's ran out. One that waits for an exam
  /// choice says that instead, on Start.
  private func gradingReturns(_ option: MockOption) -> String? {
    guard pendingChoice(option) == nil, case .writingLimitReached(let returnsOn) = status,
      option.hasWrittenTest
    else { return nil }
    return returnsOn
  }

  /// It can't start now: its written test waits for an exam choice or for tomorrow's gradings.
  private func isBlocked(_ option: MockOption) -> Bool {
    pendingChoice(option) != nil || gradingReturns(option) != nil
  }

  private var startLabel: Text {
    Text("Start", tableName: "Mock", comment: "[start-button] Starts the picked mock")
  }

  /// A Start that failed, over the bar where Start was pressed; the bar's note reads it out.
  private var failure: String? {
    status == .failed
      ? String(
        localized: "We couldn’t start the mock exam. Try again.", table: "Mock",
        comment: "Start failed")
      : nil
  }

  private func tiles(_ options: [MockOption], spansLast: Bool = false) -> some View {
    MockTiles(
      tiles: options.map(tile), picked: pickedOption?.id, spansLast: spansLast
    ) {
      picked = $0
    }
    .disabled(busy)
    .listRowSeparator(.hidden)
    .rowInsets(.top, 2)
    .rowInsets(.bottom, 0)
  }

  private func tile(_ option: MockOption) -> MockTile {
    let partial = option.kind == .objective || option.kind == .written

    return MockTile(
      id: option.id,
      name: MockLabels.optionName(option, severalDays: severalDays, tests: tests),
      day: severalDays && partial
        ? MockLabels.daySize(fullLength: true, day: option.day ?? 1) : nil,
      lastPercent: option.lastPercent,
      returns: gradingReturns(option).map(Self.returnDay),
      isScored: option.kind != .written)
  }

  private static func returnDay(_ day: String) -> String {
    let today = PlanDate.today()

    return PlanDate.days(from: today, to: day) <= 1
      ? String(localized: "Tomorrow", table: "Exam")
      : PlanDate.longDay(day, today: today)
  }

  private func start() {
    guard let pickedOption, !busy else { return }

    starting.run {
      let result = await exam.startMock(goalId: goalId, shape: pickedOption.shape)
      guard !Task.isCancelled else { return nil }

      switch result {
      case .done(.started(let id)):
        onStarted(id)
        return nil
      case .done(.preparing):
        exam.mockOptions(goalId: goalId).update { options in
          var asked = options
          asked.requested = .init(shape: pickedOption.shape, status: .preparing)
          return asked
        }
        return nil
      case .done(.refused(let limit)):
        return .refused(limit)
      case .done(.writingLimitReached(let returnsOn)):
        announcePolitely(WritingLabels.gradingReturns(returnsOn))
        return .writingLimitReached(returnsOn: returnsOn)
      case .done(.needsChoice(let groups)):
        return .needsChoice(choiceGroups: groups)
      case .done(.plusRequired):
        // The server's answer is the access now, even if the read after it fails; a later read
        // (a subscription bought) replaces it.
        let options = exam.mockOptions(goalId: goalId)
        options.update { options in
          var locked = options
          locked.access = .plusRequired
          return locked
        }
        await options.refresh()
        return .plusRequired
      case .failed: return .failed
      case .obsolete: return nil
      }
    }
  }
}

enum MockPreparing {
  static let title = LocalizedStringResource("Getting your mock exam ready", table: "Mock")
  static let chooserTitle = LocalizedStringResource(
    "Getting this mock exam ready", table: "Mock",
    comment:
      "Over the mock exam chooser's main button, after the learner picked a mock exam that isn't ready to start yet: we're writing its questions now. Other picks may start right away."
  )
  static let line = LocalizedStringResource(
    "Come back to this page to start it.", table: "Mock",
    comment:
      "Shown right under a line saying the mock exam is being prepared; 'it' is the mock exam, so don't repeat the noun."
  )
  static let keepStudying = LocalizedStringResource("Keep studying", table: "Mock")
}

struct MockSummaryRow: View {
  @Environment(AppRouter.self) private var router
  let mock: ExamMockSummary

  var body: some View {
    if let blockId = mock.blockId {
      Button {
        router.open(.mock(blockId: blockId))
      } label: {
        row.disclosureChevron()
      }
    } else {
      row
    }
  }

  private var row: some View {
    let subject = mock.shape?.kind == .area ? mock.shape?.area : nil
    let result = mock.total > 0 && mock.shape?.kind != .written ? score : nil
    let detail = [result, subject].compactMap { $0 }.joinedFacts()

    return ListRow(
      Text(MockLabels.title(number: mock.number)),
      description: detail.isEmpty ? nil : Text(verbatim: detail).monospacedDigit()
    ) {
      StatusMark(status: .done)
    } trailing: {
      Text(verbatim: PlanDate.moment(mock.finishedAt))
    }
  }

  private var score: String {
    switch mock.scoring {
    case .net:
      return String(
        localized: "Net \(MockLabels.number(mock.measure)) of \(mock.total)", table: "Mock",
        locale: .appLanguage, comment: "A net score")
    // An IRT score is only an estimate, shown as a range on the Plan, so a past mock shows its
    // right answers.
    case .irt, .raw:
      if let correct = Int(exactly: (mock.correct * 100).rounded() / 100) {
        return String(
          localized: "\(correct) of \(mock.total) right", table: "Mock",
          locale: .appLanguage, comment: "Right answers")
      }

      return String(
        localized: "\(MockLabels.number(mock.correct)) of \(mock.total) right", table: "Mock",
        locale: .appLanguage, comment: "Right answers")
    }
  }
}
