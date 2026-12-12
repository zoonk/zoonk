import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class PlanStoreTests: XCTestCase {
  func testPlanIsReadOnceAndNotAgainWhileItHasntChanged() async {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")

    await plan.load()
    await plan.refresh()
    await plan.refresh()

    let calls = await api.calls
    XCTAssertEqual(calls.plan, 1)
    XCTAssertEqual(calls.changed, 2)
    XCTAssertEqual(plan.value?.plan.planId, "plan-1")
  }

  func testPlanIsReadAgainWhenItChanged() async {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")

    await plan.load()
    await api.setChanged(true)
    await plan.refresh()

    let calls = await api.calls
    XCTAssertEqual(calls.plan, 2)
    XCTAssertEqual(calls.changed, 1)
    XCTAssertEqual(plan.value?.plan.planId, "plan-2")
  }

  func testPlanIsReadAgainOnANewDayWithoutAsking() async {
    let api = PlanAPIStub()
    let clock = TestClock(now: Date(timeIntervalSince1970: 1_800_000_000))
    let store = makeStore(api: api, clock: clock)
    let plan = store.plan(goalId: "goal")

    await plan.load()
    clock.now = clock.now.addingTimeInterval(24 * 60 * 60)
    await plan.refresh()

    let calls = await api.calls
    XCTAssertEqual(calls.plan, 2)
    XCTAssertEqual(calls.changed, 0)
  }

  func testShownPlanIsAskedAboutFromBeforeItWasRead() async {
    let api = PlanAPIStub()
    let clock = TestClock(now: Date(timeIntervalSince1970: 1_800_000_000))
    let store = makeStore(api: api, clock: clock)
    let plan = store.plan(goalId: "goal")

    await plan.load()
    await plan.refresh()

    let since = await api.lastSince
    XCTAssertEqual(since, clock.now.addingTimeInterval(-PlanStore.clockMargin))
  }

  func testAppliedChangeSaysWhatItDidAndUndoesIt() async {
    let api = PlanAPIStub()
    let editor = PlanEditor(goalId: "goal", store: makeStore(api: api))

    let applied = await editor.change([.difficultyBias("easier")], sentence: "Daily time changed.")
    XCTAssertTrue(applied)
    XCTAssertEqual(editor.latest, .applied(.stub, sentence: "Daily time changed."))

    await editor.undo()
    XCTAssertEqual(editor.latest, .undone)
    let calls = await api.calls
    XCTAssertEqual(calls.changes, [[.difficultyBias("easier")]])
    XCTAssertEqual(calls.undone, ["change-1"])
  }

  func testDismissedFocusTestSuggestionShowsOnThePlanAtOnce() async throws {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")
    await plan.load()
    let saved = try JSONDecoder().decode(
      FocusTestSummary.self,
      from: Data(
        #"{"offer":null,"state":"sitting","suggestsFocus":false}"#
          .utf8))
    await api.setSavedFocusTest(saved)

    _ = await store.updateFocusTest(goalId: "goal", FocusTestControls(suggestion: .dismissed))

    XCTAssertEqual(plan.value?.plan.focusTest, saved)
  }

  func testFailedChangeKeepsTheLatestAndFlagsIt() async {
    let api = PlanAPIStub()
    let editor = PlanEditor(goalId: "goal", store: makeStore(api: api))
    await editor.change([.difficultyBias("easier")], sentence: "Daily time changed.")

    await api.setChangeError(APIError.network)
    await editor.change([.difficultyBias("harder")], sentence: "Other")

    XCTAssertTrue(editor.failed)
    XCTAssertEqual(editor.latest, .applied(.stub, sentence: "Daily time changed."))
  }

  func testFailedChangeAsksWhetherThePlanChangedAnyway() async {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")
    await plan.load()

    await api.setChangeError(APIError.network)
    await PlanEditor(goalId: "goal", store: store).change([.difficultyBias("easier")], sentence: "")
    await plan.load()

    let calls = await api.calls
    XCTAssertEqual(calls.changed, 1)
  }

  func testAFocusChangeSendsItsFocus() throws {
    let json = try JSONEncoder().encode(PlanEdit.languageFocus(.conversation))
    let object = try JSONSerialization.jsonObject(with: json) as? [String: Any]

    XCTAssertEqual(object?["kind"] as? String, "setLanguageFocus")
    XCTAssertEqual(object?["focus"] as? String, "conversation")
  }

  func testUndoThePlanMovedPastSaysSoInsteadOfAFailedSave() async {
    let api = PlanAPIStub()
    let editor = PlanEditor(goalId: "goal", store: makeStore(api: api))
    await editor.change([.difficultyBias("easier")], sentence: "Lessons made easier.")

    await api.setUndoes(false)
    await editor.undo()

    XCTAssertFalse(editor.failed)
    XCTAssertTrue(editor.undoRefused)
    XCTAssertEqual(
      editor.latest, .applied(AppliedPlanChange.stub.withoutUndo, sentence: "Lessons made easier."))
  }

  func testExpiredSessionSignsOutInsteadOfSaving() async {
    let api = PlanAPIStub()
    let session = SessionStore.preview(account: .planTestAccount)
    let store = PlanStore(api: api, cache: AppCache(session: session))
    let editor = PlanEditor(goalId: "goal", store: store)

    await api.setChangeError(APIError.unauthorized)
    await editor.change([.difficultyBias("easier")], sentence: "")

    XCTAssertFalse(editor.failed)
    XCTAssertNil(editor.latest)
    XCTAssertNil(session.authenticatedSession)
  }

  func testAChangeMadeAsItsSheetClosesStillSaves() async throws {
    let api = PlanAPIStub()
    await api.hold(.change)
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")
    await plan.load()
    let editor = PlanEditor(goalId: "goal", store: store)

    editor.run { await editor.change([.difficultyBias("easier")], sentence: "") }
    try await api.waitForHeldCall()
    editor.cancel()
    await api.releaseHeldCall()
    // The next change waits for it to save.
    _ = await store.change(goalId: "goal", edits: [.difficultyBias("harder")])
    await api.setChanged(true)
    await plan.load()

    let calls = await api.calls
    XCTAssertEqual(calls.changes, [[.difficultyBias("easier")], [.difficultyBias("harder")]])
    XCTAssertEqual(plan.value?.plan.planId, "plan-2", "the plan reads what the change made")
    XCTAssertNil(editor.latest, "a closed sheet shows nothing of it")
  }

  func testAChangeMadeWhileAnotherSavesGoesOutAfterIt() async throws {
    let api = PlanAPIStub()
    await api.hold(.change)
    let store = makeStore(api: api)

    let editor = PlanEditor(goalId: "goal", store: store)
    let first = Task { await editor.change([.difficultyBias("easier")]) }
    try await api.waitForHeldCall()
    // Released once the second change is made and waiting.
    Task { await api.releaseHeldCall() }
    let second = await editor.change([.difficultyBias("harder")])
    _ = await first.value

    let calls = await api.calls
    XCTAssertEqual(calls.changes, [[.difficultyBias("easier")], [.difficultyBias("harder")]])
    XCTAssertTrue(second)
    XCTAssertFalse(editor.isSaving)
  }

  func testARefusedChangeReadsThePlanAgain() async {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")
    await plan.load()
    await api.setChangeOutcome(.invalid)

    await PlanEditor(goalId: "goal", store: store).change([.difficultyBias("easier")], sentence: "")
    await api.setChanged(true)
    await plan.load()

    let calls = await api.calls
    XCTAssertEqual(calls.plan, 2)
  }

  func testARefusedFocusShowsThePlanAsItIsNowAndSaysWhy() async {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")
    await plan.load()
    await api.setChangeOutcome(.invalid)
    let editor = PlanEditor(goalId: "goal", store: store)

    let startsAgain = await editor.focus(on: ["Algebra"])
    await api.setChanged(true)
    await plan.load()

    XCTAssertTrue(startsAgain, "the picks start again from the plan as it is now")
    XCTAssertFalse(editor.failed)
    XCTAssertEqual(
      PlanEditorLatestSection.announcement(of: editor.latest),
      PlanEditor.refusedFocusSentence)
    let calls = await api.calls
    XCTAssertEqual(calls.plan, 2)

    editor.forgetUnsaved()
    XCTAssertNil(editor.latest, "a new pick clears why the last one didn't save")
  }

  func testAnArchiveCannotCloseTheLessonOpenedBeforeThePlanDisappears() async throws {
    let api = PlanAPIStub()
    await api.hold(.setStatus)
    let store = makeStore(api: api)
    let router = AppRouter()
    router.select(.plan)
    let menu = GoalChanges()
    menu.set(.archived, goalId: "goal", store: store, router: router)
    try await api.waitForHeldCall()
    router.open(.lesson(lessonId: "new"))
    await api.releaseHeldCall()
    try await waitForTestCondition("Archive did not return") { !menu.isSaving }
    let calls = await api.calls
    XCTAssertEqual(calls.statuses, [.archived])
    XCTAssertEqual(router.tasks, [.lesson(lessonId: "new")])
  }

  func testAnArchiveTheLearnerLeftWhileItSavedSavesAndLeavesNothing() async throws {
    let api = PlanAPIStub()
    await api.hold(.setStatus)
    let store = makeStore(api: api)
    var left = false

    let archive = Task { await store.archive(goalId: "goal") { left = true } }
    try await api.waitForHeldCall()
    archive.cancel()
    await api.releaseHeldCall()
    _ = await archive.value

    let calls = await api.calls
    XCTAssertEqual(calls.statuses, [.archived], "the learner archived it on purpose")
    XCTAssertFalse(left, "what the learner opened since stays open")
  }

  func testAChangedPlanFromTheServerHidesItsEarlierAnswersWithoutAsking() async {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")
    let advice = store.basesAdvice(goalId: "goal")
    await plan.load()
    await advice.load()

    await api.setChanged(true)
    await plan.refresh()

    let calls = await api.calls
    XCTAssertEqual(plan.value?.plan.planId, "plan-2")
    XCTAssertNil(PlanBasesView.recommended(advice), "it described the plan before it changed")
    XCTAssertEqual(calls.advice, 1, "nobody is looking at it, so nothing asks yet")
  }

  func testAChangedPlanWithThePrerequisitesSheetOpenAsksNothingUntilItsNextOpening() async throws {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")
    let advice = store.basesAdvice(goalId: "goal")
    await plan.load()
    await advice.load()
    advice.beginViewing()
    defer { advice.endViewing() }

    await api.setChanged(true)
    await plan.refresh()
    try await waitForTestCondition("Advice did not invalidate") {
      PlanBasesView.recommended(advice) == nil
    }

    var calls = await api.calls
    XCTAssertNil(PlanBasesView.recommended(advice), "it was worked out for the plan before")
    XCTAssertEqual(calls.advice, 1, "only an opening asks for it")

    await advice.load()

    calls = await api.calls
    XCTAssertEqual(calls.advice, 2)
    XCTAssertEqual(PlanBasesView.recommended(advice), .essential)
  }

  func testAChangedPlanWithTheSameInputsKeepsItsAnswers() async {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let plan = store.plan(goalId: "goal")
    let advice = store.basesAdvice(goalId: "goal")
    await api.setPlanId("plan-1")
    await plan.load()
    await advice.load()

    await api.setChanged(true)
    await plan.refresh()

    let calls = await api.calls
    XCTAssertEqual(calls.plan, 2, "the server said it changed, so it's read again")
    XCTAssertEqual(PlanBasesView.recommended(advice), .essential)
  }

  func testAnAnswerNotReadyYetLetsTheNextOpeningAsk() async {
    let api = PlanAPIStub()
    let store = makeStore(api: api)
    let advice = store.basesAdvice(goalId: "goal")
    await api.setAnswersReady(false)
    await advice.load()

    await api.setAnswersReady(true)
    await advice.load()

    let calls = await api.calls
    XCTAssertEqual(calls.advice, 2)
    XCTAssertEqual(PlanBasesView.recommended(advice), .essential)
  }

  func testSuggestionStateBelongsToTheSessionThatMadeIt() {
    let store = makeStore(api: PlanAPIStub())
    let earlier = PlanStore.SuggestionKey(
      owner: AuthenticatedSession(bearerToken: "earlier-session"), goalId: "goal")

    store.setSuggestionState(earlier) { $0.dismissed.insert(.finished) }

    XCTAssertEqual(store.suggestionState(goalId: "goal").dismissed, [])

    store.setSuggestionState(store.suggestionKey(goalId: "goal")) { $0.dismissed.insert(.finished) }
    XCTAssertEqual(store.suggestionState(goalId: "goal").dismissed, [.finished])
  }

  private func makeStore(
    api: PlanAPIStub, clock: TestClock = TestClock(now: Date(timeIntervalSince1970: 1_800_000_000))
  ) -> PlanStore {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt

    return PlanStore(
      api: api,
      cache: AppCache(session: .preview(account: .planTestAccount)),
      calendar: calendar,
      now: { clock.now })
  }
}

@MainActor
private final class TestClock {
  var now: Date

  init(now: Date) {
    self.now = now
  }
}

/// Also Today's tests', for plan changes saved from the Plan's screens.
actor PlanAPIStub: PlanAPIClient {
  struct Calls {
    var advice = 0
    var changed = 0
    var changes: [[PlanEdit]] = []
    var plan = 0
    var statuses: [GoalStatusChange] = []
    var undone: [String] = []
  }

  private(set) var calls = Calls()
  private(set) var lastSince: Date?
  private var planId: String?
  private var advised = BaseChoice.essential
  private var answersReady = true
  private var statusFails = false
  private var changed = false
  private var changeError: Error?
  private var changeOutcome = PlanChangeOutcome.applied(.stub)
  private var undoes = true
  private var savedFocusTest: FocusTestSummary?
  private var previewed: PlanChangePreview?
  private var holds: HeldCall?
  private var shownPlan: GoalPlan?
  private var end = PlanEnd(certificates: nil)
  private var heldCall: TestContinuation<Void>?

  private var heldKind: HeldCall?
  private var completed: [HeldCall: Int] = [:]

  enum HeldCall: Hashable {
    case advice
    case change
    case preview
    case setStatus
    case continueAtNextLevel
    case skipAlphabet
  }

  /// Every read answers this plan instead of the stub's.
  func setPlan(_ plan: GoalPlan) { shownPlan = plan }
  func setPlanEnd(_ end: PlanEnd) { self.end = end }
  /// Every read answers the same plan, as a read after progress that changed nothing it plans does.
  func setPlanId(_ id: String) { planId = id }
  func setAdvised(_ choice: BaseChoice) { advised = choice }
  func setAnswersReady(_ ready: Bool) { answersReady = ready }
  func setStatusFails(_ fails: Bool) { statusFails = fails }
  func setChanged(_ changed: Bool) { self.changed = changed }
  func setChangeError(_ error: Error) { changeError = error }
  func setChangeOutcome(_ outcome: PlanChangeOutcome) { changeOutcome = outcome }
  func setUndoes(_ undoes: Bool) { self.undoes = undoes }
  func setSavedFocusTest(_ summary: FocusTestSummary) { savedFocusTest = summary }

  func setPreview(_ preview: PlanChangePreview) { previewed = preview }

  /// The next `call` waits for `releaseHeldCall()`.
  func hold(_ call: HeldCall) { holds = call }

  func waitForHeldCall(file: StaticString = #filePath, line: UInt = #line) async throws {
    try await waitForTestCondition("Plan API never received the held call", file: file, line: line)
    {
      await self.hasHeldCall
    }
  }

  private var hasHeldCall: Bool { heldCall != nil }

  func releaseHeldCall(file: StaticString = #filePath, line: UInt = #line) async {
    guard let kind = heldKind else { return }
    let before = completed[kind, default: 0]
    heldCall?.resume()
    heldCall = nil
    heldKind = nil
    _ = try? await waitForTestCondition(
      "The released plan operation did not finish", file: file, line: line
    ) {
      await self.completionCount(kind) > before
    }
  }

  private func completionCount(_ kind: HeldCall) -> Int { completed[kind, default: 0] }

  private func holdIfAsked(_ call: HeldCall) async {
    guard holds == call else {
      return
    }

    holds = nil
    heldKind = call
    await withTestVoidContinuation { continuation in
      heldCall = continuation
    }
  }

  func plan(token: String, goalId: String) async throws -> GoalPlan {
    calls.plan += 1
    return try shownPlan ?? .stub(planId: planId ?? "plan-\(calls.plan)")
  }

  func planChanged(token: String, goalId: String, since: Date) async throws -> Bool {
    calls.changed += 1
    lastSince = since
    return changed
  }

  func change(token: String, goalId: String, edits: [PlanEdit]) async throws -> PlanChangeOutcome {
    defer { completed[.change, default: 0] += 1 }
    await holdIfAsked(.change)
    // As URLSession does, a request whose task was canceled meanwhile doesn't arrive.
    try Task.checkCancellation()

    if let changeError {
      throw changeError
    }

    calls.changes.append(edits)
    return changeOutcome
  }

  func decide(
    token: String, goalId: String, changeId: String, decision: PlanChangeDecision,
    quote: PlanChangeQuote?
  ) async throws -> TodayView.PlanChange? {
    calls.undone.append(changeId)
    guard undoes else {
      return nil
    }

    return try JSONDecoder().decode(TodayView.PlanChange.self, from: Self.undoneChange)
  }

  private static let undoneChange = Data(
    #"""
    {"canApply":false,"canUndo":false,"effect":null,"examDocument":"notice","lessonsKnown":0,"quote":"q1",
    "id":"change-1","kind":"edited","officialDate":null,"operations":[],"reason":null,
    "source":"planEdit","status":"undone"}
    """#.utf8)

  func updateFocusTest(token: String, goalId: String, controls: FocusTestControls) async throws
    -> FocusTestSummary
  {
    guard let savedFocusTest else {
      throw APIError.notFound
    }

    return savedFocusTest
  }

  func syllabus(token: String, goalId: String) async throws -> GoalSyllabus {
    throw APIError.notFound
  }
  func standing(token: String, goalId: String) async throws -> GoalStanding {
    throw APIError.notFound
  }
  func languageStanding(token: String, goalId: String) async throws -> LanguageStanding {
    throw APIError.notFound
  }
  func languageUnits(token: String, goalId: String) async throws -> LanguageUnitsOverview {
    throw APIError.notFound
  }
  func planEnd(token: String, goalId: String) async throws -> PlanEnd {
    end
  }

  func setStatus(token: String, goalId: String, status: GoalStatusChange) async throws
    -> GoalStatusOutcome
  {
    defer { completed[.setStatus, default: 0] += 1 }
    await holdIfAsked(.setStatus)
    try Task.checkCancellation()
    calls.statuses.append(status)

    guard !statusFails else {
      throw APIError.network
    }

    return .saved
  }
  func rename(token: String, goalId: String, displayName: String) async throws -> Bool { true }
  func preview(token: String, goalId: String, edits: [PlanEdit]) async throws -> PlanChangePreview?
  {
    defer { completed[.preview, default: 0] += 1 }
    await holdIfAsked(.preview)
    return previewed
  }
  func chooseExamOption(token: String, goalId: String, group: String, subjects: [String])
    async throws -> PlanChangeOutcome
  { .unchanged(nil) }
  func chooseTools(
    token: String, goalId: String, tools: [String], choice: ToolChoice, system: String?,
    whileWriting: @escaping @MainActor () -> Void
  ) async throws -> PlanChangeOutcome { .unchanged(nil) }
  func basesAdvice(token: String, goalId: String) async throws -> PlanBasesAdvice {
    calls.advice += 1
    // Worked out when asked, for the plan of that moment.
    let answer = PlanBasesAdvice(ready: answersReady, recommended: advised)
    defer { completed[.advice, default: 0] += 1 }
    await holdIfAsked(.advice)
    return answer
  }
  func continueAtNextLevel(token: String, goalId: String) async throws -> Bool {
    defer { completed[.continueAtNextLevel, default: 0] += 1 }
    await holdIfAsked(.continueAtNextLevel)
    return false
  }
  func skipAlphabet(token: String, goalId: String) async throws -> Bool {
    defer { completed[.skipAlphabet, default: 0] += 1 }
    await holdIfAsked(.skipAlphabet)
    return false
  }
  func goalGenerationId(token: String, goalId: String) async throws -> String? { nil }
  func restartGeneration(token: String, goalId: String) async throws -> String? { nil }
  nonisolated func generationEvents(id: String, token: String)
    -> AsyncThrowingStream<GenerationEvent, Error>
  { AsyncThrowingStream { $0.finish() } }
  func outline(token: String, goalId: String, skillId: String) async throws -> SkillOutline {
    throw APIError.notFound
  }
  func createOutline(token: String, goalId: String, skillId: String) async throws -> OutlineRequest
  { .unavailable }
}

extension AppliedPlanChange {
  fileprivate static let stub = AppliedPlanChange(
    canUndo: true, effect: nil, id: "change-1", status: "applied")
}

extension GoalPlan {
  static func stub(planId: String) throws -> GoalPlan {
    try goalPlanFixture(planId: planId)
  }
}

extension CurrentAccount {
  static let planTestAccount = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false),
      subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test",
      id: "plan-test-user",
      image: nil,
      name: "Learner",
      username: "learner"))
}
