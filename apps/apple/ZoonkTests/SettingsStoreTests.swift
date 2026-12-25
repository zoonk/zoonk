import XCTest

@testable import Zoonk

@MainActor
final class SettingsStoreTests: XCTestCase {
  func testAnUnansweredProfileQuestionDoesNotSaveAnEmptyDraft() async {
    let question = ProfileQuestionView(
      id: .tools, options: [], saved: .init(picks: [], studies: [], text: ""), status: nil,
      version: 1)
    let store = makeStore(api: SettingsAPIStub(profileQuestion: question))
    await store.profileQuestions.load()
    var draft = ProfileDraft(question)
    draft.text = "  "

    let saved = await store.answerProfileQuestion(draft)

    XCTAssertFalse(saved)
  }

  /// A remembered fact is on its question's row or in the list, never on neither.
  func testAboutYouListsEveryFactNoQuestionShows() {
    func question(_ id: ProfileQuestion, _ text: String) -> ProfileQuestionView {
      ProfileQuestionView(
        id: id, options: [], saved: .init(picks: [], studies: [], text: text), status: .answered,
        version: 1)
    }

    func fact(_ statement: String, _ question: ProfileQuestion?) -> MemoryFact {
      MemoryFact(
        id: statement, statement: statement, category: .background, source: .told,
        createdAt: .distantPast, profileQuestion: question)
    }

    let profile = ProfileQuestions(
      memoryEnabled: true, questions: [question(.work, "Nurse"), question(.play, "")])
    let notes = profile.notes(in: [
      fact("shown on its row", .work), fact("reworded, so its row is empty", .play),
      fact("from a chat", nil),
    ])

    XCTAssertEqual(notes.map(\.statement), ["reworded, so its row is empty", "from a chat"])
  }

  /// An answer whose facts the buddy forgot opens empty; Save waits for a change.
  func testAboutYouSaveWaitsForAChange() {
    let emptied = ProfileQuestionView(
      id: .tools, options: [], saved: .init(picks: [], studies: [], text: ""),
      status: .answered, version: 1)
    var picked = ProfileDraft(emptied)
    picked.toggle("figma")

    XCTAssertFalse(ProfileDraft(emptied).savesAChange(emptied))
    XCTAssertTrue(picked.savesAChange(emptied))

    let answered = ProfileQuestionView(
      id: .tools, options: [], saved: .init(picks: ["figma"], studies: [], text: ""),
      status: .answered, version: 1)
    var cleared = ProfileDraft(answered)
    cleared.toggle("figma")

    XCTAssertFalse(ProfileDraft(answered).savesAChange(answered))
    XCTAssertTrue(cleared.savesAChange(answered))
  }

  /// Nothing saved isn't a decline: declining a question never answered saves one.
  func testAboutYouSavesADeclineOfAQuestionNeverAnswered() {
    for id in [ProfileQuestion.work, .addressForm] {
      let unanswered = ProfileQuestionView(
        id: id, options: [], saved: .init(picks: [], studies: [], text: ""), status: nil,
        version: 1)
      var draft = ProfileDraft(unanswered)
      draft.toggleDeclinedByRow()

      XCTAssertTrue(draft.savesAChange(unanswered), "\(id)")
    }
  }

  /// An answer whose facts were deleted in Memory isn't declined, so declining it saves.
  func testAboutYouSavesADeclineOfAnAnswerWhoseFactsWereDeleted() {
    let emptied = ProfileQuestionView(
      id: .work, options: [], saved: .init(picks: [], studies: [], text: ""),
      status: .answered, version: 1)
    var draft = ProfileDraft(emptied)
    draft.toggleDeclinedByRow()

    XCTAssertTrue(draft.savesAChange(emptied))
  }

  func testRefusedPreferenceGoesBackAndSaysSo() async {
    let api = SettingsAPIStub(updateError: APIError.unavailable)
    let store = makeStore(api: api)
    await store.preferences.load()

    let saved = await store.updatePreferences(.soundsEnabled(false))

    XCTAssertEqual(store.preferences.value?.soundsEnabled, true)
    XCTAssertFalse(saved)
  }

  /// The buddy offers a country before any screen read the preferences.
  func testAPreferenceSavedBeforeItLoadedReachesTheServer() async {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    let portugal = CountryChoice(code: "PT", name: "Portugal")

    let saved = await store.updatePreferences(.homeCountry(portugal))

    XCTAssertTrue(saved)
    let updates = await api.updates
    XCTAssertEqual(updates, [.homeCountry(portugal)])
    XCTAssertEqual(store.preferences.value?.homeCountry?.code, "PT")
  }

  func testAPreferenceThatCouldNotLoadSaysItDidNotSave() async {
    let api = SettingsAPIStub(preferencesError: APIError.unavailable)
    let store = makeStore(api: api)

    let saved = await store.updatePreferences(
      .homeCountry(CountryChoice(code: "PT", name: "Portugal")))

    XCTAssertFalse(saved)
    let updates = await api.updates
    XCTAssertEqual(updates, [])
  }

  func testPreferencesChosenWhileTheyLoadSaveInTheOrderChosen() async throws {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    await api.holdPreferences(for: "preview-session")

    let portugal = PreferencesUpdate.homeCountry(CountryChoice(code: "PT", name: "Portugal"))
    let brazil = PreferencesUpdate.homeCountry(CountryChoice(code: "BR", name: "Brazil"))

    let first = Task { await store.updatePreferences(portugal) }
    try await api.heldPreferences.waitUntilHeld()
    let second = Task { await store.updatePreferences(brazil) }
    for _ in 0..<10 {
      await Task.yield()
    }
    api.heldPreferences.release()
    _ = await first.value
    _ = await second.value

    let updates = await api.updates
    XCTAssertEqual(updates, [portugal, brazil])
    XCTAssertEqual(store.preferences.value?.homeCountry?.code, "BR")
  }

  func testAPreferenceChosenBeforeTheNextLearnerSignedInIsNotSavedAsTheirs() async throws {
    let accounts = SwitchingAccountAPI()
    let session = await accounts.signedIn(as: "learner-a")
    let cache = AppCache(session: session)
    let api = SettingsAPIStub()
    let store = SettingsStore(api: api, cache: cache)
    await api.holdPreferences(for: "token-learner-a")

    let save = Task {
      await store.updatePreferences(.homeCountry(CountryChoice(code: "PT", name: "Portugal")))
    }
    try await api.heldPreferences.waitUntilHeld()
    await accounts.signIn(session, as: "learner-b")
    cache.followSession()
    await store.preferences.load()
    api.heldPreferences.release()
    _ = await save.value

    let tokens = await api.updateTokens
    XCTAssertEqual(tokens, [])
    XCTAssertNil(store.preferences.value?.homeCountry)
  }

  func testAFailedSaveLeavesALaterChangeOfTheSameSetting() async throws {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    await store.preferences.load()
    await api.hold(.soundsEnabled(false))

    let first = Task { await store.updatePreferences(.soundsEnabled(false)) }
    try await api.heldUpdateResponse.waitUntilHeld()
    let second = Task { await store.updatePreferences(.soundsEnabled(true)) }
    await waitUntil { store.preferences.value?.soundsEnabled == true }
    api.heldUpdateResponse.release(throwing: APIError.unavailable)
    _ = await first.value
    _ = await second.value

    XCTAssertEqual(store.preferences.value?.soundsEnabled, true)
    let updates = await api.updates
    XCTAssertEqual(updates, [.soundsEnabled(false), .soundsEnabled(true)], "sent in order")
  }

  func testTwoFailedSavesShowWhatTheServerHas() async throws {
    let api = SettingsAPIStub(updateError: APIError.unavailable)
    let store = makeStore(api: api)
    await store.preferences.load()
    await api.hold(.soundsEnabled(false))

    let first = Task { await store.updatePreferences(.soundsEnabled(false)) }
    try await api.heldUpdateResponse.waitUntilHeld()
    let second = Task { await store.updatePreferences(.soundsEnabled(true)) }
    await waitUntil { store.preferences.value?.soundsEnabled == true }
    api.heldUpdateResponse.release(throwing: APIError.unavailable)
    _ = await first.value
    _ = await second.value

    XCTAssertEqual(store.preferences.value?.soundsEnabled, true, "neither limit saved")
  }

  func testAFailedEditLeavesAFactDeletedAfterIt() async throws {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    await store.memory.load()
    await api.holdEdits()

    let edit = Task { await store.updateMemoryFact(id: MemoryFact.sciFi.id, statement: "Reads") }
    try await api.heldEdit.waitUntilHeld()
    let deletion = Task { await store.deleteMemoryFact(id: MemoryFact.evenings.id) }
    await waitUntil { store.memory.value?.facts.count == 1 }
    api.heldEdit.release(throwing: APIError.network)
    _ = await edit.value
    _ = await deletion.value

    XCTAssertEqual(store.memory.value?.facts, [.sciFi], "the deleted fact stays deleted")
  }

  func testAnUndoAnsweredAfterAnotherDeletionLeavesThatOneUndoable() async throws {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    let changes = MemoryChanges()
    await store.memory.load()
    changes.delete(id: MemoryFact.evenings.id, settings: store)
    await waitUntil { changes.removal?.fact == .evenings }
    await api.holdDeletes()

    changes.delete(id: MemoryFact.sciFi.id, settings: store)
    try await api.heldDelete.waitUntilHeld()
    changes.undo(try XCTUnwrap(changes.removal), settings: store)
    api.heldDelete.release()
    await waitUntil { store.memory.value?.facts == [.evenings] }
    await waitUntil { changes.removal?.fact == .sciFi }

    XCTAssertNil(changes.removal?.status, "the later deletion can still be undone")
  }

  func testDeletedFactLeavesTheListAndCanComeBack() async {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    await store.memory.load()

    let deletion = await store.deleteMemoryFact(id: MemoryFact.evenings.id)

    XCTAssertEqual(store.memory.value?.facts, [.sciFi])
    guard case .done(let deleted)? = deletion else {
      return XCTFail("Expected the deleted fact, got \(String(describing: deletion))")
    }
    XCTAssertEqual(deleted, .evenings)

    let undo = await store.undoDeletion(of: deleted)

    XCTAssertEqual(store.memory.value?.facts, [.sciFi, .evenings])
    XCTAssertEqual(undo, .undone)
    let restoredFactIds = await api.restoredFactIds
    XCTAssertEqual(restoredFactIds, [MemoryFact.evenings.id])
  }

  func testRemovingTheLastTwoFactsKeepsEachUndoBoundToItsFact() async throws {
    let store = makeStore(api: SettingsAPIStub())
    let changes = MemoryChanges()
    await store.memory.load()
    changes.delete(id: MemoryFact.sciFi.id, settings: store)
    await waitUntil { changes.removal?.fact == .sciFi }
    let first = try XCTUnwrap(changes.removal)
    changes.delete(id: MemoryFact.evenings.id, settings: store)
    await waitUntil { changes.removal?.fact == .evenings }
    XCTAssertEqual(store.memory.value?.facts, [])

    await store.memory.refresh()
    XCTAssertEqual(store.memory.value?.facts, [])
    let last = try XCTUnwrap(changes.removal)
    changes.undo(last, settings: store)
    await waitUntil { changes.removal == first }
    XCTAssertEqual(store.memory.value?.facts, [.evenings])
    changes.undo(last, settings: store)
    XCTAssertEqual(changes.removal, first)
    changes.undo(first, settings: store)
    await waitUntil { changes.removal == nil }
    await store.memory.refresh()
    XCTAssertEqual(store.memory.value?.facts, [.sciFi, .evenings])
  }

  func testASecondUndoTapWhileTheFirstRunsRestoresNothingMore() async throws {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    let changes = MemoryChanges()
    await store.memory.load()
    changes.delete(id: MemoryFact.evenings.id, settings: store)
    await waitUntil { changes.removal?.fact == .evenings }

    changes.undo(try XCTUnwrap(changes.removal), settings: store)
    changes.undo(try XCTUnwrap(changes.removal), settings: store)
    await waitUntil { changes.removal == nil }

    let restoredFactIds = await api.restoredFactIds
    XCTAssertEqual(restoredFactIds, [MemoryFact.evenings.id])
  }

  func testFailedDeletionKeepsTheFactAndSaysSo() async {
    let store = makeStore(api: SettingsAPIStub(deleteError: APIError.network))
    let changes = MemoryChanges()
    await store.memory.load()

    changes.delete(id: MemoryFact.evenings.id, settings: store)
    await waitUntil { changes.saveFailed }

    XCTAssertEqual(store.memory.value?.facts, [.sciFi, .evenings])
    XCTAssertNil(changes.removal)
  }

  func testUndoThatChangedSinceSaysItCouldNotAndIsNotSentAgain() async throws {
    let api = SettingsAPIStub(restoreChangedSince: true)
    let store = makeStore(api: api)
    let changes = MemoryChanges()
    await store.memory.load()
    changes.delete(id: MemoryFact.evenings.id, settings: store)
    await waitUntil { changes.removal?.fact == .evenings }

    changes.undo(try XCTUnwrap(changes.removal), settings: store)
    await waitUntil { changes.removal?.status == .changedSince }
    changes.undo(try XCTUnwrap(changes.removal), settings: store)

    XCTAssertEqual(changes.removal?.status, .changedSince)
    XCTAssertFalse(changes.saveFailed)
    XCTAssertEqual(store.memory.value?.facts, [.sciFi])
    let restoreCount = await api.restoreCount
    XCTAssertEqual(restoreCount, 1)
  }

  func testUndoThatDidNotGoThroughCanBeTriedAgain() async throws {
    let api = SettingsAPIStub(restoreError: APIError.network)
    let store = makeStore(api: api)
    let changes = MemoryChanges()
    await store.memory.load()
    changes.delete(id: MemoryFact.evenings.id, settings: store)
    await waitUntil { changes.removal?.fact == .evenings }

    changes.undo(try XCTUnwrap(changes.removal), settings: store)
    await waitUntil { changes.removal?.status == .failed }

    XCTAssertFalse(changes.saveFailed)
    XCTAssertEqual(store.memory.value?.facts, [.sciFi])

    changes.undo(try XCTUnwrap(changes.removal), settings: store)
    await waitUntil { changes.removal?.status == .failed }

    let restoreCount = await api.restoreCount
    XCTAssertEqual(restoreCount, 2)
  }

  func testAFailedDeletionStillSaysSoWhenALaterChangeSaves() async throws {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    let changes = MemoryChanges()
    await store.memory.load()
    await api.holdDeletes()

    changes.delete(id: MemoryFact.evenings.id, settings: store)
    try await api.heldDelete.waitUntilHeld()
    changes.save(.memorySwitch) { await store.setMemoryEnabled(false) }
    api.heldDelete.release(throwing: APIError.network)
    try await waitForTestCondition("The save failure did not arrive") { changes.saveFailed }
  }

  func testLeavingMemoryEndsItsNoticeAndWhatsStillOut() async throws {
    let api = SettingsAPIStub()
    let store = makeStore(api: api)
    let changes = MemoryChanges()
    await store.memory.load()
    changes.delete(id: MemoryFact.evenings.id, settings: store)
    await waitUntil { changes.removal?.fact == .evenings }
    await api.holdDeletes()

    changes.delete(id: MemoryFact.sciFi.id, settings: store)
    try await api.heldDelete.waitUntilHeld()
    changes.leave()
    api.heldDelete.release(throwing: APIError.network)
    await waitUntil { store.memory.value?.facts == [.sciFi] }

    XCTAssertNil(changes.removal)
    XCTAssertFalse(changes.saveFailed, "a failure that lands after leaving says nothing")
  }

  func testExpiredSessionSignsOutWithoutSayingTheSaveFailed() async {
    let session = SessionStore.preview(account: .planTestAccount)
    let store = SettingsStore(
      api: SettingsAPIStub(updateError: APIError.unauthorized), cache: AppCache(session: session))
    await store.preferences.load()

    let saved = await store.updatePreferences(.soundsEnabled(false))

    XCTAssertNil(session.account)
    XCTAssertTrue(saved, "a signed-out learner is told nothing")
  }

  func testAWriteThatReturnsAfterTheNextLearnerLoadedChangesNothingOfTheirs() async throws {
    let accounts = SwitchingAccountAPI()
    let session = await accounts.signedIn(as: "learner-a")
    let cache = AppCache(session: session)
    let api = SettingsAPIStub()
    let store = SettingsStore(api: api, cache: cache)
    await store.memory.load()
    await api.holdDeletes()

    let deletion = Task { await store.deleteMemoryFact(id: MemoryFact.evenings.id) }
    try await api.heldDelete.waitUntilHeld()
    await accounts.signIn(session, as: "learner-b")
    cache.followSession()
    await store.memory.load()
    let learnerBFacts = store.memory.value?.facts
    api.heldDelete.release(throwing: APIError.network)
    let result = await deletion.value

    XCTAssertEqual(learnerBFacts, [.learnerB])
    XCTAssertEqual(store.memory.value?.facts, [.learnerB], "A's facts never come back as B's")
    guard case .obsolete? = result else {
      return XCTFail("Expected nothing to say to B, got \(String(describing: result))")
    }
  }

  private func waitUntil(
    file: StaticString = #filePath, line: UInt = #line, _ condition: () -> Bool
  ) async {
    _ = try? await waitForTestCondition("The state did not arrive", file: file, line: line) {
      condition()
    }
  }

  func testEditingTheNewSentenceUsesItsSavedIDAndAFailedRemovalKeepsTheEdit() async {
    let store = makeStore(api: SettingsAPIStub(deleteError: APIError.network))
    await store.sayings.load()
    let added = await store.addSaying("Use examples.")
    XCTAssertTrue(added)
    XCTAssertEqual(store.sayings.value?.map(\.id), ["saved"])

    let edited = await store.editSaying(id: "saved", text: "Use examples from astronomy.")
    XCTAssertTrue(edited)
    let removed = await store.removeSaying(id: "saved")
    XCTAssertFalse(removed)
    XCTAssertEqual(store.sayings.value?.map(\.text), ["Use examples from astronomy."])
  }

  private func makeStore(api: SettingsAPIStub) -> SettingsStore {
    SettingsStore(
      api: api, cache: AppCache(session: SessionStore.preview(account: .planTestAccount)))
  }
}

private actor SettingsAPIStub: SettingsAPIClient {
  func getSayings(token: String) async throws -> [LearnerSaying] { [] }

  func addSaying(_ text: String, token: String) async throws -> LearnerSaying {
    .init(createdAt: .now, goalId: nil, id: "saved", source: .settings, text: text)
  }

  func editSaying(id: String, text: String, token: String) async throws -> LearnerSaying {
    .init(createdAt: .now, goalId: nil, id: id, source: .settings, text: text)
  }

  func removeSaying(id: String, token: String) async throws {
    if let deleteError { throw deleteError }
  }

  private(set) var updates: [PreferencesUpdate] = []
  private(set) var updateTokens: [String] = []
  private(set) var restoredFactIds: [String] = []
  private(set) var restoreCount = 0
  private var holdsDeletes = false
  let heldDelete = HeldReply()
  private var heldUpdate: PreferencesUpdate?
  let heldUpdateResponse = HeldReply()
  private var holdsEdits = false
  let heldEdit = HeldReply()
  private var heldPreferencesToken: String?
  let heldPreferences = HeldReply()

  private let preferencesError: Error?
  private let updateError: Error?
  private let deleteError: Error?
  private let restoreError: Error?
  private let restoreChangedSince: Bool
  private let profileQuestion: ProfileQuestionView?

  init(
    preferencesError: Error? = nil,
    updateError: Error? = nil,
    deleteError: Error? = nil,
    restoreError: Error? = nil,
    restoreChangedSince: Bool = false,
    profileQuestion: ProfileQuestionView? = nil
  ) {
    self.preferencesError = preferencesError
    self.updateError = updateError
    self.deleteError = deleteError
    self.restoreError = restoreError
    self.restoreChangedSince = restoreChangedSince
    self.profileQuestion = profileQuestion
  }

  func getPreferences(token: String) async throws -> LearningPreferences {
    if token == heldPreferencesToken {
      heldPreferencesToken = nil
      try await heldPreferences.wait()
    }

    if let preferencesError {
      throw preferencesError
    }

    return .settingsTestFixture
  }

  func updatePreferences(token: String, _ update: PreferencesUpdate) async throws
    -> LearningPreferences
  {
    updates.append(update)
    updateTokens.append(token)

    if update == heldUpdate {
      heldUpdate = nil
      try await heldUpdateResponse.wait()
    }

    if let updateError {
      throw updateError
    }

    return update.applied(to: .settingsTestFixture)
  }

  func holdPreferences(for token: String) {
    heldPreferencesToken = token
  }

  func hold(_ update: PreferencesUpdate) {
    heldUpdate = update
  }

  private var deletedIDs: Set<String> = []

  func getMemory(token: String) async throws -> LearnerMemory {
    token == "token-learner-b"
      ? LearnerMemory(enabled: true, facts: [.learnerB])
      : LearnerMemory(
        enabled: true, facts: [MemoryFact.sciFi, .evenings].filter { !deletedIDs.contains($0.id) })
  }

  nonisolated func setMemoryEnabled(token: String, _ enabled: Bool) async throws {}

  func updateMemoryFact(token: String, factId: String, statement: String) async throws
    -> MemoryFact
  {
    if holdsEdits {
      try await heldEdit.wait()
    }

    return .evenings
  }

  func holdEdits() {
    holdsEdits = true
  }

  func deleteMemoryFact(token: String, factId: String) async throws -> MemoryFact {
    if holdsDeletes {
      try await heldDelete.wait()
    }

    if let deleteError {
      throw deleteError
    }

    deletedIDs.insert(factId)
    return [MemoryFact.sciFi, .evenings].first { $0.id == factId } ?? .evenings
  }

  func holdDeletes() {
    holdsDeletes = true
  }

  func restoreMemoryFact(token: String, factId: String) async throws -> [MemoryFact]? {
    restoreCount += 1

    if let restoreError {
      throw restoreError
    }

    guard !restoreChangedSince else {
      return nil
    }

    deletedIDs.remove(factId)
    restoredFactIds.append(factId)
    return [MemoryFact.sciFi, .evenings].filter { $0.id == factId }
  }

  nonisolated func getAllowance(token: String) async throws -> PlanAllowance {
    PlanAllowance(tier: .free)
  }

  nonisolated func getFreePlan() async throws -> FreePlan {
    throw APIError.unavailable
  }

  func getWebPlus(token: String) async throws -> WebPlus {
    throw APIError.notFound
  }

  nonisolated func getProfileQuestions(token: String) async throws -> ProfileQuestions {
    guard let profileQuestion else { throw APIError.unavailable }
    return ProfileQuestions(memoryEnabled: true, questions: [profileQuestion])
  }

  nonisolated func answerProfileQuestion(
    token: String, _ input: Components.Schemas.ProfileAnswerInput
  ) async throws -> ProfileQuestionView {
    guard let profileQuestion else { throw APIError.unavailable }
    return profileQuestion
  }

  func exportAccountData(token: String) async throws -> Data {
    Data()
  }
}

extension LearningPreferences {
  fileprivate static let settingsTestFixture = LearningPreferences(
    buddy: BuddyChoice(kind: .otto, name: nil, glasses: .round),
    buddyPicked: true,
    availableGlasses: [.round],

    soundsEnabled: true)
}

extension MemoryFact {
  fileprivate static let sciFi = MemoryFact(
    id: "fact-sci-fi", statement: "Likes science fiction", category: .preferences, source: .told,
    createdAt: Date(timeIntervalSince1970: 2_000))
  fileprivate static let learnerB = MemoryFact(
    id: "fact-learner-b", statement: "Learner B's own fact", category: .goals, source: .told,
    createdAt: Date(timeIntervalSince1970: 3_000))
  fileprivate static let evenings = MemoryFact(
    id: "fact-evenings", statement: "Studies at night", category: .routine, source: .told,
    createdAt: Date(timeIntervalSince1970: 1_000))
}
