import Foundation
import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class OnboardingStoreTests: XCTestCase {
  func testTheRevealShowsTheAudienceChangeBeforeTheNewPlanIsReady() throws {
    var onboarding = try view()
    onboarding.goal.audience = try PracticeJSON.recode(
      GoalAudience(built: .practitioner, switching: nil),
      as: Components.Schemas.PathGoal.AudiencePayload.self)
    var summaryGoal = onboarding.revealGoal(summaryGoal: nil)
    XCTAssertEqual(summaryGoal.audience?.shown, .practitioner)

    summaryGoal.audience = GoalAudience(built: .practitioner, switching: .general)
    summaryGoal.rebuild = .preparing
    let goal = onboarding.revealGoal(summaryGoal: summaryGoal)

    XCTAssertEqual(goal.audience?.shown, .general)
    XCTAssertEqual(goal.rebuild, .preparing)
  }

  func testAnUploadWhoseAnswerWasLostReadsWhatIsLeftAgain() async {
    let session = SessionStore.preview(account: .planTestAccount)
    let cache = AppCache(session: session)
    let server = DraftServer(Self.draft(prompt: "notes", goalsLeft: 2))
    let store = OnboardingStore(
      clients: .test(server),
      cache: cache, session: session)
    let uploads = cache.resource(audience: .signedIn, domains: [.allowance]) { _ in
      await server.uploadsLeft
    }
    await uploads.load()
    XCTAssertEqual(uploads.value, 1)

    do {
      _ = try await store.attach(.link("https://example.com/notes"))
      XCTFail("The upload response was lost")
    } catch {
      XCTAssertEqual(error as? OnboardingError, .failed(.unavailable))
    }

    await uploads.load()
    XCTAssertEqual(uploads.value, 0)
  }

  func testLessonOnesReadsThatKeepFailingStopTheWaitUntilReconnect() async {
    let server = UnreachableReads()
    let store = makeStore(transport: server)

    let followed = await store.followFirstLesson(goalID: "goal", every: .milliseconds(1)) { _ in
      false
    }
    let reads = await server.reads
    XCTAssertFalse(followed, "Three failed reads in a row show a lost connection")
    XCTAssertEqual(reads, 3)

    // Reconnect reads again, and starts nothing else.
    _ = await store.followFirstLesson(goalID: "goal", every: .milliseconds(1)) { _ in false }
    let afterReconnect = await server.reads
    let others = await server.others
    XCTAssertEqual(afterReconnect, 6)
    XCTAssertEqual(others, [])
  }

  func testAnUploadKeepsOnlyTheFileExtensionSoItsPathIsASCII() {
    XCTAssertEqual(OnboardingStore.uploadExtension("한국사 프린트.PDF"), ".pdf")
    XCTAssertEqual(OnboardingStore.uploadExtension("  Résumé final.docx  "), ".docx")
    XCTAssertEqual(OnboardingStore.uploadExtension("사진"), "")
    XCTAssertEqual(OnboardingStore.uploadExtension("archive.사진"), "")
  }

  func testBackOffersOnlyTheCardJustConfirmedForAnUnrevealedSetup() throws {
    var setup = try view()
    setup.goal.details = try PracticeJSON.recode(["onboardingId": Self.draftID])
    setup.goalIds = [setup.goal.id]
    let confirmation = DraftVisit.Confirmation(
      draft: Self.draft(prompt: "Spanish", goalsLeft: 1),
      goals: .init(first: setup.goal.id, ids: setup.goalIds))
    XCTAssertTrue(confirmation.matches(setup))

    setup.planRevealed = true
    XCTAssertFalse(confirmation.matches(setup))
    setup.planRevealed = false
    setup.goalIds.append(Self.goalID)
    XCTAssertFalse(confirmation.matches(setup), "A new goal in the group must not be cleared")
    setup.goalIds.removeLast()
    setup.goal.details = try PracticeJSON.recode(["onboardingId": Self.otherSourceID])
    XCTAssertFalse(confirmation.matches(setup))
  }

  func testARevealedGoalsSetupOpensTodayOnlyWithNothingLeftToAsk() throws {
    var setup = try view()
    setup.planRevealed = true
    XCTAssertTrue(setup.livesOnToday(tailor: false), "No steps is only the plan")
    XCTAssertFalse(setup.livesOnToday(tailor: true))

    setup.steps = [.contentCountry, .plan]
    XCTAssertFalse(setup.livesOnToday(tailor: false), "The country is still asked")

    setup.steps = [.plan]
    setup.planRevealed = false
    XCTAssertFalse(setup.livesOnToday(tailor: false))
  }

  func testEditingAConfirmedCardReleasesItsWholeGroupOnce() async throws {
    let ids = [Self.goalID, "00000000-0000-4000-8000-0000000000a2"]
    let server = ReleaseTransport(status: .noContent)
    let store = makeStore(transport: server)
    let visit = DraftVisit()
    visit.confirmation = .init(
      draft: Self.draft(prompt: "Spanish and French", goalsLeft: 2),
      goals: .init(first: Self.goalID, ids: ids))

    let released = try await visit.releaseForEdit(using: store)
    XCTAssertTrue(released)
    XCTAssertNil(visit.confirmation)
    _ = try await visit.releaseForEdit(using: store)
    let requests = await server.requests
    XCTAssertEqual(requests.map(\.path), ["/v1/goal-understandings/\(Self.draftID)/release"])
    XCTAssertEqual(requests.map(\.ids), [ids])
  }

  func testAConflictOrLimitKeepsTheConfirmedGoalAvailableToResume() async throws {
    for status: HTTPResponse.Status in [.conflict, .forbidden, .init(code: 402), .tooManyRequests] {
      let visit = DraftVisit()
      visit.confirmation = .init(
        draft: Self.draft(prompt: "Spanish", goalsLeft: 1),
        goals: .init(first: Self.goalID, ids: [Self.goalID]))
      let store = makeStore(transport: ReleaseTransport(status: status))
      let released = try await visit.releaseForEdit(using: store)
      XCTAssertFalse(released)
      XCTAssertEqual(visit.confirmation?.goals.first, Self.goalID)
      let error = try XCTUnwrap(visit.editError)
      switch status {
      case .conflict: XCTAssertTrue(error.isFailure)
      case .forbidden: XCTAssertTrue(error.needsAccount)
      default: XCTAssertEqual(error.limit, .dailyGoals)
      }
    }
  }

  func testAnAnswerALimitRefusedKeepsTheLimitForItsNotice() async throws {
    let limits: [(HTTPResponse.Status, HelpLimit)] = [
      (.init(code: 402), .limitReached(period: .day, tier: .free)),
      (.forbidden, .limitReached(period: .total, tier: .guest)),
      (.tooManyRequests, .limitReached(period: .day, tier: .plus)),
    ]
    let answer = try JSONDecoder().decode(
      OnboardingAnswer.self, from: Data(#"{"question":"target","target":"Analyst"}"#.utf8))

    for (status, limit) in limits {
      let store = makeStore(transport: RefusedAnswerTransport(status: status))

      do {
        _ = try await store.answer(answer, goalID: Self.goalID)
        XCTFail("The answer was taken")
      } catch let refusal as OnboardingError {
        XCTAssertEqual(refusal.helpLimit, limit)
      }
    }
  }

  func testBackKeepsOnlyAnExplicitCountryAndPrefersTheAnswerStillSaving() throws {
    var setup = try view()
    for kind in [Components.Schemas.PathGoal.KindPayload.learn, .exam] {
      setup.goal.kind = kind
      setup.contentCountry.picked = nil
      XCTAssertNil(setup.countryPick(given: nil), "The language default is not a pick")
      setup.contentCountry.picked = .init(code: "PT", name: "Portugal")
      XCTAssertEqual(setup.countryPick(given: nil)?.code, "PT")
      let changed = OnboardingAnswer.PathOnboardingAnswerInputContentCountry(
        .init(country: "BR", question: .contentCountry))
      XCTAssertEqual(setup.countryPick(given: changed)?.code, "BR")
      let skipped = OnboardingAnswer.PathOnboardingAnswerInputContentCountry(
        .init(question: .contentCountry))
      XCTAssertNil(setup.countryPick(given: skipped))
    }
  }

  func testBackReopensADateSkippedThisVisitWithoutTheGoalsDate() throws {
    var setup = try view()
    setup.goal.examDate = "2027-06-01"
    XCTAssertEqual(setup.datePick(given: nil), "2027-06-01")
    let skipped = OnboardingAnswer.PathOnboardingAnswerInputTargetDate(
      .init(question: .targetDate, targetDate: nil))
    XCTAssertNil(setup.datePick(given: skipped))
  }

  func testAnEditSavedWhileTheCardWasReadShowsTheEditAndReadsTheCardAgain() async throws {
    let server = DraftServer(Self.draft(prompt: "Spanish", goalsLeft: 2))
    let store = makeStore(transport: server)
    let card = store.draft(id: Self.draftID)
    await card.load()

    await server.holdNextEdit(answering: Self.draft(prompt: "Spanish, fixed", goalsLeft: 2))
    let saving = Task {
      try await store.revise(draftID: Self.draftID, field: .displayName, goal: 0, value: "Fixed")
    }
    try await server.heldEdit.waitUntilHeld()
    // Meanwhile another goal took a free slot, and a read without the fix landed.
    await server.serve(Self.draft(prompt: "Spanish", goalsLeft: 1))
    await card.refresh()
    await server.serve(Self.draft(prompt: "Spanish, fixed", goalsLeft: 1))
    await server.releaseHeldEdit()
    try await saving.value

    XCTAssertEqual(card.value?.prompt, "Spanish, fixed", "The read doesn't hide the fix")
    XCTAssertEqual(card.freshState, .loading, "The edit's room may be older than the read's")

    await card.load()

    XCTAssertEqual(card.value, Self.draft(prompt: "Spanish, fixed", goalsLeft: 1))
  }

  func testAnEditThatFailedReadsTheCardAgainInCaseItLanded() async {
    let server = DraftServer(Self.draft(prompt: "Spanish", goalsLeft: 2))
    let store = makeStore(transport: server)
    let card = store.draft(id: Self.draftID)
    await card.load()
    await server.failEdits()

    do {
      try await store.revise(draftID: Self.draftID, field: .displayName, goal: 0, value: "Fixed")
      XCTFail("The failed save is thrown")
    } catch {
      XCTAssertEqual(error as? OnboardingError, .failed(.unavailable))
    }

    XCTAssertEqual(card.freshState, .loading)
  }

  func testAnEditSavedWhileTheShownCardWasBeingReadReadsItAgain() async throws {
    let server = DraftServer(Self.draft(prompt: "Spanish", goalsLeft: 2))
    let store = makeStore(transport: server)
    let card = store.draft(id: Self.draftID)
    card.beginViewing()
    defer { card.endViewing() }
    await card.load()

    await server.holdNextEdit(answering: Self.draft(prompt: "Spanish, fixed", goalsLeft: 2))
    let saving = Task {
      try await store.revise(draftID: Self.draftID, field: .displayName, goal: 0, value: "Fixed")
    }
    try await server.heldEdit.waitUntilHeld()
    // Meanwhile another goal took a free slot, and the shown card started reading its draft again.
    await server.serve(Self.draft(prompt: "Spanish, fixed", goalsLeft: 1))
    await server.holdNextRead()
    card.invalidate()
    try await server.heldRead.waitUntilHeld()
    await server.releaseHeldEdit()
    try await saving.value
    let readAgain = await server.waitForReadAfterEdit()
    server.heldRead.release()
    await card.load()

    XCTAssertTrue(readAgain, "The edit doesn't drop the read it replaced")
    XCTAssertEqual(card.value, Self.draft(prompt: "Spanish, fixed", goalsLeft: 1))
  }

  /// Back to a draft whose goal was just made, before its read: the card offers no second create,
  /// so the draft makes one goal.
  func testADraftReadAgainAfterItsGoalWasMadeOffersNoSecondCreate() async throws {
    let server = DraftServer(Self.draft(prompt: "Why is the sky blue?", goalsLeft: 2))
    let store = makeStore(transport: server)
    let card = store.draft(id: Self.draftID)
    await card.load()
    let shown = try XCTUnwrap(card.value)
    var made: String?

    await DraftCreation().create(from: card) {
      try await store.createExplanation(draft: shown, question: "Why?")
    } then: {
      made = $0.first
    }?.value

    // A new visit to the draft before its read says the goal is made.
    let second = DraftCreation().create(from: card) {
      try await store.createExplanation(draft: shown, question: "Why?")
    } then: { _ in
    }
    let creates = await server.creates

    XCTAssertNotNil(made)
    XCTAssertNil(second, "the stale card offers no create")
    XCTAssertEqual(creates, 1)
  }

  /// The visit leaves while its create is out (a link left it) and the draft is opened again: the
  /// draft it was made from is stale, so the new card offers no second create until it's read.
  func testANewCardAfterTheVisitLeftWhileTheCreateIsOutOffersNoSecondCreate() async throws {
    let server = DraftServer(Self.draft(prompt: "Why is the sky blue?", goalsLeft: 2))
    let store = makeStore(transport: server)
    let card = store.draft(id: Self.draftID)
    await card.load()
    let shown = try XCTUnwrap(card.value)
    await server.holdNextCreate()
    let first = DraftCreation()

    let leadsOn = first.create(from: card) {
      try await store.createExplanation(draft: shown, question: "Why?")
    } then: { _ in
    }
    try await server.heldCreate.waitUntilHeld()
    first.leave(card)

    let second = DraftCreation().create(from: card) {
      try await store.createExplanation(draft: shown, question: "Why?")
    } then: { _ in
    }
    let creates = await server.creates

    XCTAssertNil(second, "the new card offers no create")
    XCTAssertEqual(creates, 1)

    server.heldCreate.release()
    await leadsOn?.value
  }

  /// A read after the create that names its goal leads to the goal's setup, and offers no create.
  func testADraftReadThatNamesItsGoalOffersNoCreate() async throws {
    let server = DraftServer(Self.draft(prompt: "Why is the sky blue?", goalsLeft: 2))
    let store = makeStore(transport: server)
    let card = store.draft(id: Self.draftID)
    await card.load()
    let shown = try XCTUnwrap(card.value)

    await DraftCreation().create(from: card) {
      try await store.createExplanation(draft: shown, question: "Why?")
    } then: { _ in
    }?.value
    await server.serve(
      Self.draft(prompt: "Why is the sky blue?", goalsLeft: 1, goalID: Self.goalID))
    await card.load()

    let again = DraftCreation().create(from: card) {
      try await store.createExplanation(draft: shown, question: "Why?")
    } then: { _ in
    }
    let creates = await server.creates

    XCTAssertEqual(card.freshValue?.goalId, Self.goalID, "the card goes on with the goal's setup")
    XCTAssertNil(again)
    XCTAssertEqual(creates, 1)
  }

  /// A draft opened again later still has the material it was sent with, a photo with nothing to
  /// read on it included, so new words on it start with that material. What it was for isn't sent
  /// back: the new words say it.
  func testNewWordsOnAReopenedDraftStartWithItsMaterial() async throws {
    var reopened = Self.draft(prompt: "test on Friday", goalsLeft: 2)
    reopened.materialIntent = .exam
    reopened.sources = [
      .init(id: Self.sourceID, readStatus: .readable, title: "Cell cycle notes"),
      .init(id: Self.otherSourceID, readStatus: .unreadable, title: "Whiteboard.jpg"),
    ]
    let server = DraftServer(reopened)
    let store = makeStore(transport: server)
    let card = store.draft(id: Self.draftID)
    await card.load()

    let saved = try XCTUnwrap(card.value)
    let edited = SentGoal(draft: saved, revision: .words("biology test on Friday"))
    _ = try await store.understand(goal: edited.words, material: edited.sentMaterial)
    let starts = await server.starts
    let start = try XCTUnwrap(starts.first)

    XCTAssertEqual(start.goal, "biology test on Friday")
    XCTAssertEqual(start.sourceIds, [Self.sourceID, Self.otherSourceID])
    XCTAssertNil(start.materialIntent)

    XCTAssertTrue(
      UnderstoodRows.materialRow(sources: saved.sources, missing: false)?.editsMaterial == true)
    XCTAssertTrue(UnderstoodRows.materialRow(sources: [], missing: true)?.editsMaterial == true)
    let replacement = BoxMaterial(
      sent: AttachedSource(id: Self.goalID, title: "Clearer photo", readStatus: .readable))
    let fixed = SentGoal(draft: saved, revision: .material(saved.materialToKeep + [replacement]))
    XCTAssertEqual(fixed.words, "test on Friday")
    XCTAssertEqual(fixed.sentMaterial.sourceIDs, [Self.sourceID, Self.goalID])
    XCTAssertEqual(fixed.sentMaterial.intent, .exam)
  }

  /// An answer to a draft's question names that draft and the earlier question it changes, so the
  /// server reads the goal again with the answer, its words and material taken from the draft,
  /// instead of reading the words as a new goal that asks the same question again.
  func testAnAnswerNamesTheDraftAndTheQuestionItChanges() async throws {
    let server = DraftServer(Self.draft(prompt: "a support engineer role at Stripe", goalsLeft: 2))
    let store = makeStore(transport: server)
    let answer = Components.Schemas.GoalClarificationAnswer(
      answer: "A job interview", draftId: Self.draftID, turn: 0)

    _ = try await store.understand(
      goal: "a support engineer role at Stripe", material: SentMaterial(), answering: answer)
    let starts = await server.starts
    let start = try XCTUnwrap(starts.first)

    XCTAssertEqual(start.answering?.value1, answer)
    XCTAssertNil(start.sourceIds, "The server takes the material from the answered draft")
  }

  /// A question sent with material, from the box or as new words on a draft ("Read it again"), is
  /// asked about that material in its words; without material it opens its explanation.
  func testAQuestionWithMaterialIsAskedAboutItWhateverSentIt() {
    var draft = Self.draft(prompt: "Why does mitosis need checkpoints?", goalsLeft: 2)
    draft.status = .understood
    draft.understanding = .init(
      value1: .PathGoalUnderstandingExplain(
        .init(question: "Mitosis checkpoints", status: .explain)))
    XCTAssertNil(draft.materialQuestion, "with no material, it opens an explanation")

    draft.sources = [.init(id: Self.sourceID, readStatus: .readable, title: "Cell cycle notes")]
    XCTAssertEqual(draft.materialQuestion, "Why does mitosis need checkpoints?")

    draft.understanding = .init(
      value1: .PathGoalUnderstandingUnclear(
        .init(choices: [], question: "Which part of mitosis?", status: .unclear)))
    XCTAssertNil(draft.materialQuestion, "only a question is asked about the material")
  }

  /// A start refused for material that's gone names it by id, so the box marks just that.
  func testAStartRefusedForGoneMaterialNamesTheGoneSources() async throws {
    let server = DraftServer(Self.draft(prompt: "test on Friday", goalsLeft: 2))
    await server.refuseStarts(unavailable: [Self.sourceID])
    let store = makeStore(transport: server)
    let sent = SentMaterial(sourceIDs: [Self.sourceID, Self.otherSourceID], intent: .exam)

    do {
      _ = try await store.understand(goal: "test on Friday", material: sent)
      XCTFail("The start is refused")
    } catch {
      XCTAssertEqual(error as? OnboardingError, .materialUnavailable(sourceIDs: [Self.sourceID]))
    }
  }

  /// A question about material still being read is refused as that, so the question stays in the
  /// box to ask again instead of showing as a failed answer.
  func testAQuestionBeforeTheMaterialIsReadIsRefusedAsStillReading() async {
    let store = makeStore(transport: DraftServer(Self.draft(prompt: "notes", goalsLeft: 2)))

    do {
      _ = try await store.askMaterial(question: "What is mitosis?", sourceIDs: [Self.sourceID])
      XCTFail("The question is refused")
    } catch {
      XCTAssertEqual(error as? OnboardingError, .materialReading)
    }
  }

  func testASlowRestoreCannotAttachMaterialToAQuestionTheLearnerHasAlreadyStartedTyping()
    async throws
  {
    let server = DraftServer(Self.draft(prompt: "test", goalsLeft: 2))
    let dependencies = AppDependencies.hosted(
      transport: server, learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()
    let saved = dependencies.onboardingStore.startMaterial()
    await saved.read.load()
    await saved.save([Self.sourceID]).value
    await server.holdNextRead()

    let window = try show(
      GoalStartScreen().appDependencies(dependencies).environment(AppRouter()).zoonkStyles())
    try await server.heldRead.waitUntilHeld()
    XCTAssertTrue(requestViews(PastingTextView.self, in: window).isEmpty)
    server.heldRead.release()
    try await waitForTestCondition { !self.requestViews(PastingTextView.self, in: window).isEmpty }
    let starts = await server.starts
    XCTAssertTrue(starts.isEmpty, "Restoring material never submits it")
  }

  /// The goal limit's page offers Subscribe, and subscribing there brings the box back.
  func testMaterialThatLoadsBehindTheGoalLimitIsInTheBoxOnceTheLimitLifts() async throws {
    let server = DraftServer(Self.draft(prompt: "test", goalsLeft: 2))
    await server.limitGoals(to: 1)
    let dependencies = AppDependencies.hosted(
      transport: server, learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()
    await server.holdNextRead()

    let window = try show(
      GoalStartScreen().appDependencies(dependencies).environment(AppRouter()).zoonkStyles())
    try await server.heldRead.waitUntilHeld()
    let allowance = dependencies.settingsStore.allowance
    try await waitForTestCondition { allowance.value?.goalStartLimit == .activeGoals }
    server.heldRead.release()
    // A read asked for after the held one was let go, so that one has landed too.
    await dependencies.onboardingStore.startMaterial().read.load()
    XCTAssertTrue(requestViews(PastingTextView.self, in: window).isEmpty)

    await server.limitGoals(to: nil)
    dependencies.cache.invalidate([.userSubscription])
    try await waitForTestCondition { !self.requestViews(PastingTextView.self, in: window).isEmpty }
  }

  /// iCloud Keychain brings the new sign-in, and the account is the same, so Start stays open.
  func testStartStaysAfterTheLearnerSignsInAgainOnAnotherDevice() async throws {
    let (session, credentials) = await signedInOnTwoDevices()
    let server = DraftServer(Self.draft(prompt: "test", goalsLeft: 2))
    let dependencies = AppDependencies(
      clients: .test(server), session: session, imageLoader: .gray, subscriptionStore: .live(),
      learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()

    let window = try show(
      GoalStartScreen().appDependencies(dependencies).environment(AppRouter()).zoonkStyles())
    try await waitForTestCondition { !self.requestViews(PastingTextView.self, in: window).isEmpty }
    let field = try XCTUnwrap(requestViews(PastingTextView.self, in: window).first)
    field.becomeFirstResponder()
    field.insertText("Vaccines")

    try credentials.save("second")
    await session.reconcileSynchronizedCredential()
    XCTAssertEqual(session.authenticatedSession?.bearerToken, "second")
    dependencies.cache.followSession()
    await dependencies.learnerSummaryStore.summary.load()
    try await waitForTestCondition("Start went blank or lost the words") {
      self.requestViews(PastingTextView.self, in: window).first?.text == "Vaccines"
    }
  }

  func testAGoalThatNamesTheLearnersNotesAsksForThemOnceAndSendsThemWithTheSameWords()
    async throws
  {
    let goal = "help me study my notes"
    let server = DraftServer(Self.unclear(goal, asks: "Which class?"))
    await server.answerUploads(source: Self.sourceID)
    let dependencies = AppDependencies.hosted(
      transport: server, learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()
    try await readsWhatVoiceOverReads()
    let offer = String(localized: OwnMaterialCopy.title)

    func start() throws -> UIWindow {
      dependencies.onboardingStore.send(SentGoal(words: goal))
      return try show(
        GoalStartScreen().appDependencies(dependencies).environment(AppRouter()).zoonkStyles())
    }

    let skipped = try start()
    try await waitForTestCondition { self.spoken(in: skipped).contains(offer) }
    try await activate("Not now", in: skipped)
    try await waitForTestCondition { self.spoken(in: skipped).contains("Which class?") }
    await server.serve(Self.unclear(goal, asks: "Which chapter?", id: Self.otherDraftID))
    try await activate("Geology", in: skipped)
    try await activate("Continue", in: skipped)
    try await waitForTestCondition { self.spoken(in: skipped).contains("Which chapter?") }
    XCTAssertFalse(spoken(in: skipped).contains(offer), "asked once for the same words")

    let added = try start()
    try await waitForTestCondition { self.spoken(in: added).contains(offer) }
    try await waitForTestCondition { !self.requestViews(PastingTextView.self, in: added).isEmpty }
    let field = try XCTUnwrap(requestViews(PastingTextView.self, in: added).first)
    field.becomeFirstResponder()
    field.insertText("Igneous rocks form from cooling magma.")
    try await activate("Continue", in: added)
    try await waitForTestCondition { await server.starts.last?.sourceIds == [Self.sourceID] }
    let sent = await server.starts.last

    XCTAssertEqual(sent?.goal, goal)
    XCTAssertNotNil(sent?.answersFrom, "what they answered on the draft still holds")
  }

  func testClosingAStartAfterRemovingMaterialSavesInOrderAndDoesNotOverwriteAnotherWindow()
    async throws
  {
    let server = DraftServer(Self.draft(prompt: "test", goalsLeft: 2))
    let store = makeStore(transport: server)
    let first = store.startMaterial()
    let second = store.startMaterial()
    await first.read.load()
    await second.read.load()

    let add = first.save([Self.sourceID])
    let remove = first.save([])
    await add.value
    await remove.value
    XCTAssertFalse(first.failed)
    XCTAssertEqual(first.read.value?.sources.map(\.id), [])

    await second.save([Self.otherSourceID]).value
    XCTAssertTrue(second.failed)
    let reopened = store.startMaterial()
    await reopened.read.load()
    XCTAssertEqual(reopened.read.value?.sources.map(\.id), [])
  }

  func testStartClearsOnHandoffAndRestoresOnlyRegisteredSourcesOnBack() async throws {
    let server = DraftServer(Self.draft(prompt: "test", goalsLeft: 2))
    let session = SessionStore.preview(account: .planTestAccount)
    let store = makeStore(transport: server, session: session)
    let draft = store.startMaterial()
    await draft.read.load()
    let composer = MaterialComposer()
    composer.restore(draft)
    let file = BoxMaterial(
      sent: AttachedSource(id: Self.sourceID, title: "Notes", readStatus: .readable))
    composer.items = [BoxMaterial(kind: .text, value: "Local paste"), file]
    composer.leave()
    try await waitForTestCondition { draft.read.value?.sources.map(\.id) == [Self.sourceID] }

    let reopened = store.startMaterial()
    await reopened.read.load()
    let box = MaterialComposer()
    box.restore(reopened)
    XCTAssertEqual(box.items, [file])
    box.handedOff()
    try await waitForTestCondition { reopened.read.value?.sources.isEmpty == true }
    let afterHandoff = store.startMaterial()
    await afterHandoff.read.load()
    XCTAssertEqual(afterHandoff.read.value?.sources.map(\.id), [])

    box.returnedToStart()
    try await waitForTestCondition { reopened.read.value?.sources.map(\.id) == [Self.sourceID] }
    let afterBack = store.startMaterial()
    await afterBack.read.load()
    XCTAssertEqual(afterBack.read.value?.sources.map(\.id), [Self.sourceID])

    box.items.append(
      BoxMaterial(
        sent: AttachedSource(id: Self.otherSourceID, title: "Photo", readStatus: .readable)))
    try await waitForTestCondition {
      reopened.read.value?.sources.map(\.id) == [Self.sourceID, Self.otherSourceID]
    }

    box.handedOff()
    try await waitForTestCondition { reopened.read.value?.sources.isEmpty == true }
    let otherWindow = store.startMaterial()
    await otherWindow.read.load()
    await otherWindow.save([Self.otherSourceID]).value
    box.returnedToStart()
    try await waitForTestCondition { reopened.failed }
    let afterConflict = store.startMaterial()
    await afterConflict.read.load()
    XCTAssertEqual(afterConflict.read.value?.sources.map(\.id), [Self.otherSourceID])

    await session.expire(try XCTUnwrap(session.authenticatedSession))
    XCTAssertFalse(reopened.isCurrent)
    XCTAssertNil(reopened.read.value)
  }

  /// A wait drawn again, or Reconnect, follows the run on a new connection: its clock is the first's.
  func testARunsLaterConnectionsKeepItsFirstClock() {
    let store = makeStore(transport: ReleaseTransport(status: .ok))

    XCTAssertEqual(store.clockOffset(run: "run", measured: 2), 2)
    XCTAssertEqual(store.clockOffset(run: "run", measured: 8), 2)
    XCTAssertEqual(store.clockOffset(run: "other", measured: 8), 8)
  }

  func testABoxKeptThroughANewSignInNeverOverwritesWhatTheOtherDeviceSaved() async throws {
    let (session, credentials) = await signedInOnTwoDevices()
    let store = makeStore(
      transport: DraftServer(Self.draft(prompt: "test", goalsLeft: 2)), session: session)
    let draft = store.startMaterial()
    await draft.read.load()
    await draft.save([Self.sourceID]).value
    let composer = MaterialComposer()
    composer.restore(draft)

    try credentials.save("second")
    await session.reconcileSynchronizedCredential()
    let otherDevice = store.startMaterial()
    await otherDevice.read.load()
    await otherDevice.save([Self.otherSourceID]).value
    composer.items = []
    try await waitForTestCondition { draft.failed }

    let reopened = store.startMaterial()
    await reopened.read.load()
    XCTAssertEqual(reopened.read.value?.sources.map(\.id), [Self.otherSourceID])
  }

  /// Saving another token is iCloud Keychain bringing the other device's sign-in.
  private func signedInOnTwoDevices() async -> (SessionStore, InMemorySessionCredentialStore) {
    let credentials = InMemorySessionCredentialStore(token: "first")
    let session = SessionStore(
      api: SwitchingAccountAPI(), credentialStore: credentials,
      googleAuthentication: GoogleAuthenticationClient())
    await session.restore()
    return (session, credentials)
  }

  private func makeStore(
    transport: some ClientTransport, session: SessionStore = .preview(account: .planTestAccount)
  ) -> OnboardingStore {
    return OnboardingStore(
      clients: .test(transport),
      cache: AppCache(session: session), session: session)
  }

  private static let draftID = "00000000-0000-4000-8000-0000000000d1"

  private static let otherDraftID = "00000000-0000-4000-8000-0000000000d2"

  private static let goalID = "00000000-0000-4000-8000-0000000000a1"

  private static let sourceID = "00000000-0000-4000-8000-0000000000c1"

  private static let otherSourceID = "00000000-0000-4000-8000-0000000000c2"

  private static func draft(prompt: String, goalsLeft: Int, goalID: String? = nil)
    -> OnboardingDraft
  {
    OnboardingDraft(
      activeGoalsLeft: goalsLeft, generationId: nil, goalId: goalID, id: draftID,
      materialIntent: nil, materialMissing: false, prompt: prompt, sources: [], status: .failed,
      timeZone: "America/Sao_Paulo", understanding: nil)
  }

  private static func unclear(_ prompt: String, asks question: String, id: String = draftID)
    -> OnboardingDraft
  {
    var draft = draft(prompt: prompt, goalsLeft: 2)
    draft.id = id
    draft.status = .understood
    draft.understanding = .init(
      value1: .PathGoalUnderstandingUnclear(
        .init(
          choices: ["Geology", "Biology"], offersMaterial: true, question: question,
          status: .unclear)))
    return draft
  }

  private func view() throws -> GoalOnboarding {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601

    return try decoder.decode(
      GoalOnboarding.self,
      from: Data(
        #"""
        {"profile":{"memoryEnabled":true,"questions":[]},"bookedExam":false,"contentCountry":{"picked":null,"defaultCountry":{"code":"US","name":"United States"},"suggested":[]},"dateProblem":null,"decidesWhatFollows":[],"examChoices":[],"examDays":null,"examJobs":[],"examSubjects":[],"examWorth":[],"firstLesson":null,"generationId":"follower-run","goal":{"contentCountry":null,"countryDependent":false,"createdAt":"2026-11-08T00:00:00Z","dailyMinutes":15,"details":{},"examBlueprintId":null,"examCountry":null,"examplesCountry":null,"id":"00000000-0000-0000-0000-000000000001","isActive":true,"kind":"learn","language":"en","languageCountry":{"code":"US","name":"United States"},"languageFlag":null,"plan":null,"primaryCourseId":null,"prompt":"Vaccines","readingScript":null,"rebuild":"none","regionChoices":[],"scriptChoices":[],"status":"active","studyDays":[],"suggested":[],"studyTime":null,"targetDate":null,"targetLanguage":null,"targetRegion":null,"timezone":null,"title":"Vaccines","displayName":"Vaccines"},"goalIds":[],"languageAim":null,"planReadiness":{"readingNotice":false,"ready":false},"planRevealed":false,"guide":{"aboutYouQuestions":0,"firstGoal":true,"goalAnswers":[],"lesson":{"hold":null,"preparationMinutes":null,"state":"ready","title":null},"planQuestions":0,"questionsLater":false,"steps":[{"key":"goal","state":"done"},{"key":"personalize","state":"done"},{"key":"lesson","state":"current"},{"key":"plan","state":"todo"}],"testMinutes":null},"required":[],"quickTestMinutes":0,"recommendedMinutes":15,"startsOnRecommended":false,"steps":[],"timeChoices":[],"canTailor":false}
        """#.utf8))
  }
}

private struct RefusedAnswerTransport: ClientTransport {
  let status: HTTPResponse.Status

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let limit =
      status == .forbidden
      ? #"{"period":"total","resource":"aiSpend","tier":"guest"}"#
      : #"{"period":"day","resource":"aiSpend","tier":"\#(status.code == 402 ? "free" : "plus")"}"#

    return jsonResponse(
      #"{"error":{"code":"USAGE_LIMIT_REACHED","message":"Limit","details":{"limit":\#(limit)}}}"#,
      status: status)
  }
}

private actor ReleaseTransport: ClientTransport {
  let status: HTTPResponse.Status
  private(set) var requests: [(path: String, ids: [String])] = []

  init(status: HTTPResponse.Status) {
    self.status = status
  }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "releaseConfirmedSetup", request.method == .post, let body else {
      throw APIError.unavailable
    }

    let input = try JSONDecoder().decode(
      Components.Schemas.ReleaseConfirmedSetupInput.self,
      from: try await Data(collecting: body, upTo: .max))
    requests.append((baseURL.path() + (request.path ?? ""), input.goalIds))

    if status == .noContent { return (HTTPResponse(status: status), nil) }

    if status == .conflict {
      return jsonResponse(
        #"{"error":{"code":"CONFLICT","message":"Setup changed"}}"#, status: status)
    }
    let tier = status == .forbidden ? "guest" : status.code == 402 ? "free" : "plus"
    let period = status == .forbidden ? "total" : "day"
    return jsonResponse(
      #"{"error":{"code":"USAGE_LIMIT_REACHED","message":"Limit","details":{"limit":{"period":"\#(period)","resource":"goal","tier":"\#(tier)"}}}}"#,
      status: status)
  }
}

/// Answers draft reads with the draft it serves now. A held edit or read waits to answer until
/// released, so another request can land meanwhile.
actor DraftServer: ClientTransport {
  private(set) var uploadsLeft = 1
  enum CreateAnswer {
    case created
    case refused
    case unavailable
  }

  private var served: OnboardingDraft
  private var material = StartMaterial(revision: nil, sources: [])
  private var editAnswer: OnboardingDraft?
  let heldEdit = HeldReply()
  private var editsFail = false
  private var holdsRead = false
  let heldRead = HeldReply()
  private var editAnswered = false
  private var readsAfterEdit = 0
  private(set) var creates = 0
  private(set) var reads = 0
  private(set) var starts: [Components.Schemas.GoalUnderstandingInput] = []
  private var createAnswer = CreateAnswer.created
  private var holdsCreate = false
  let heldCreate = HeldReply()
  private var unavailableSources: [String]?
  private var uploadedSource: String?
  private var goalLimit: Int?

  init(_ draft: OnboardingDraft) {
    served = draft
  }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    if operationID == "createUpload" {
      if let uploadedSource {
        return jsonResponse(
          #"{"checkingVisibility":false,"source":{"fetchedAt":"2026-12-09T12:00:00.000Z","id":"\#(uploadedSource)","kind":"upload","language":"en","mimeType":"text/plain","publisher":null,"readStatus":"readable","reusePolicy":null,"title":"Notes","url":null,"validUntil":null,"visibility":"private"}}"#,
          status: .created)
      }

      uploadsLeft = 0
      return (HTTPResponse(status: .internalServerError), nil)
    }

    if operationID == "getCurrentUserAllowance" {
      return jsonResponse(
        #"{"tier":"free","activeGoals":{"limit":\#(goalLimit.map(String.init) ?? "null"),"used":1},"examPrep":{"includesMockExams":false},"generatedLessons":null,"unfinishedLesson":null,"resets":{"day":"2026-12-15T00:00:00.000Z"},"items":[]}"#
      )
    }

    var answer = served

    if operationID == "saveStartMaterial", let body {
      let sent = try JSONDecoder().decode(
        Components.Schemas.StartMaterialInput.self,
        from: try await Data(collecting: body, upTo: .max))
      guard sent.revision == material.revision else {
        return (HTTPResponse(status: .conflict), nil)
      }
      material = StartMaterial(
        revision: UUID().uuidString.lowercased(),
        sources: sent.sourceIds.map { .init(id: $0, readStatus: .readable, title: "Notes") })
    }

    if operationID == "getGoalUnderstanding" {
      reads += 1

      if editAnswered {
        readsAfterEdit += 1
      }
    }

    if holdsRead, operationID == "getStartMaterial" || operationID == "getGoalUnderstanding" {
      holdsRead = false
      try await heldRead.wait()
    }

    if operationID == "getStartMaterial" || operationID == "saveStartMaterial" {
      return jsonResponse(try JSONEncoder().encode(material))
    }

    if operationID == "createGoals" {
      creates += 1

      if holdsCreate {
        holdsCreate = false
        try await heldCreate.wait()
      }

      switch createAnswer {
      case .created: break
      case .refused:
        return jsonResponse(
          #"{"error":{"code":"SLOW_DOWN","message":"Slow down"}}"#, status: .tooManyRequests)
      case .unavailable:
        return (HTTPResponse(status: .internalServerError), nil)
      }

      return jsonResponse(
        #"{"firstLesson":null,"generations":[],"goals":[\#(createdGoal)],"refused":[]}"#,
        status: .created)
    }

    if operationID == "askMaterialQuestion" {
      return jsonResponse(
        #"{"error":{"code":"materialReading","message":"Still reading"}}"#, status: .conflict)
    }

    if operationID == "createGoalUnderstanding", let body {
      starts.append(
        try JSONDecoder().decode(
          Components.Schemas.GoalUnderstandingInput.self,
          from: try await Data(collecting: body, upTo: .max)))

      if let unavailableSources {
        let details = try String(decoding: JSONEncoder().encode(unavailableSources), as: UTF8.self)

        return jsonResponse(
          #"{"error":{"code":"MATERIAL_UNAVAILABLE","details":{"sourceIds":\#(details)},"message":"Gone"}}"#,
          status: .unprocessableContent)
      }

      return (
        HTTPResponse(
          status: .created,
          headerFields: [
            .contentType: "application/json",
            HTTPField.Name("Location")!: "/v1/goal-understandings/\(served.id)",
          ]),
        HTTPBody(try JSONEncoder().encode(served))
      )
    }

    if operationID == "reviseGoalUnderstanding" {
      if editsFail {
        return (HTTPResponse(status: .internalServerError), nil)
      }

      if let editAnswer {
        try await heldEdit.wait()
        answer = editAnswer
      }
    }

    return jsonResponse(try JSONEncoder().encode(answer))
  }

  func serve(_ draft: OnboardingDraft) {
    served = draft
  }

  func holdNextEdit(answering draft: OnboardingDraft) {
    editAnswer = draft
  }

  func releaseHeldEdit() {
    editAnswered = true
    heldEdit.release()
  }

  func refuseStarts(unavailable sourceIDs: [String]) {
    unavailableSources = sourceIDs
  }

  func answerUploads(source id: String) {
    uploadedSource = id
  }

  func limitGoals(to limit: Int?) {
    goalLimit = limit
  }

  func answerCreates(_ answer: CreateAnswer) {
    createAnswer = answer
  }

  func holdNextCreate() {
    holdsCreate = true
  }

  func holdNextRead() {
    holdsRead = true
  }

  func waitForReadAfterEdit() async -> Bool {
    _ = try? await waitForTestCondition("The follow-up read never started") {
      await self.readsAfterEdit > 0
    }

    return readsAfterEdit > 0
  }

  func failEdits() {
    editsFail = true
  }
}

/// The client reads dates with fractional seconds, as the API writes them.
private let createdGoal =
  #"{"contentCountry":null,"countryDependent":false,"createdAt":"2026-11-08T00:00:00.000Z","dailyMinutes":15,"details":{},"examBlueprintId":null,"examCountry":null,"examplesCountry":null,"id":"00000000-0000-0000-0000-000000000001","isActive":true,"kind":"learn","language":"en","languageCountry":{"code":"US","name":"United States"},"languageFlag":null,"plan":null,"primaryCourseId":null,"prompt":"Vaccines","readingScript":null,"rebuild":"none","regionChoices":[],"scriptChoices":[],"status":"active","studyDays":[],"suggested":[],"studyTime":null,"targetDate":null,"targetLanguage":null,"targetRegion":null,"timezone":null,"title":"Vaccines","displayName":"Vaccines"}"#

/// Every onboarding read fails as a lost connection does.
private actor UnreachableReads: ClientTransport {
  private(set) var reads = 0
  private(set) var others: [String] = []

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    if operationID == "getOnboarding" {
      reads += 1
    } else {
      others.append(operationID)
    }

    throw URLError(.notConnectedToInternet)
  }
}
