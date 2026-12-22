import Foundation
import Observation

@MainActor
@Observable
final class SettingsStore {
  let preferences: Resource<LearningPreferences>
  let sayings: Resource<[LearnerSaying]>
  let memory: Resource<LearnerMemory>
  /// About you: what the learner answered, with each question's options in their language.
  let profileQuestions: Resource<ProfileQuestions>
  let allowance: Resource<PlanAllowance>
  let freePlan: Resource<FreePlan>
  let plusPlans: Resource<PlusPlans>
  /// `.notFound` without Plus bought on the website, and for a guest.
  let webPlus: Resource<WebPlus>

  private let api: any SettingsAPIClient
  private let cache: AppCache
  private let preferenceSaves: QueuedSaves<LearningPreferences>
  private let sayingSaves: QueuedSaves<[LearnerSaying]>
  private let memorySaves: QueuedSaves<LearnerMemory>
  private let answers: LearnerSaves

  init(api: any SettingsAPIClient, cache: AppCache) {
    self.api = api
    self.cache = cache
    answers = LearnerSaves(cache: cache)

    func signedIn<Value: Equatable & Sendable>(
      _ domains: Set<DataDomain>, _ load: @escaping (String) async throws -> Value
    ) -> Resource<Value> {
      cache.resource(audience: .signedIn, domains: domains) { session in
        guard let session else {
          return nil
        }

        return try await load(session.bearerToken)
      }
    }

    let preferences: Resource<LearningPreferences> = signedIn([.learningProfile]) {
      try await api.getPreferences(token: $0)
    }
    let memory: Resource<LearnerMemory> = signedIn([.memory]) {
      try await api.getMemory(token: $0)
    }
    let sayings: Resource<[LearnerSaying]> = signedIn([.learningProfile]) {
      try await api.getSayings(token: $0)
    }
    self.sayings = sayings
    sayingSaves = QueuedSaves(sayings, cache: cache)
    self.preferences = preferences
    self.memory = memory
    profileQuestions = signedIn([.memory, .learningProfile]) {
      try await api.getProfileQuestions(token: $0)
    }
    allowance = signedIn([.allowance, .goals, .userSubscription]) {
      try await api.getAllowance(token: $0)
    }
    preferenceSaves = QueuedSaves(preferences, cache: cache)
    memorySaves = QueuedSaves(memory, cache: cache)
    freePlan = cache.resource(audience: .everyone) { _ in try await api.getFreePlan() }
    plusPlans = cache.resource(audience: .everyone, isEmpty: \.products.isEmpty) { _ in
      try await PlusPlans.load()
    }
    webPlus = signedIn([.userSubscription]) { try await api.getWebPlus(token: $0) }
  }

  /// False when it didn't save.
  @discardableResult
  func updatePreferences(_ update: PreferencesUpdate) async -> Bool {
    let result = await save(update.applied, in: preferenceSaves, changing: [.learningProfile]) {
      [api] in
      try await api.updatePreferences(token: $0.bearerToken, update)
    } confirm: {
      update.copied(from: $1, to: $0)
    }

    return saved(result)
  }

  /// False when it didn't save.
  @discardableResult
  func setMemoryEnabled(_ enabled: Bool) async -> Bool {
    let change = { (memory: LearnerMemory) in LearnerMemory(enabled: enabled, facts: memory.facts) }

    let result = await save(change, in: memorySaves, changing: [.memory]) { [api] in
      try await api.setMemoryEnabled(token: $0.bearerToken, enabled)
    } confirm: { memory, _ in
      change(memory)
    }

    return saved(result)
  }

  /// False when it didn't save.
  @discardableResult
  func updateMemoryFact(id: String, statement: String) async -> Bool {
    let change = { (memory: LearnerMemory) in
      memory.replacingFact(id: id) { $0.statement = statement }
    }

    let result = await save(change, in: memorySaves, changing: [.memory]) { [api] in
      try await api.updateMemoryFact(token: $0.bearerToken, factId: id, statement: statement)
    } confirm: { memory, _ in
      change(memory)
    }

    return saved(result)
  }

  /// Done with the fact it deleted, which its undo brings back.
  func deleteMemoryFact(id: String) async -> MutationResult<MemoryFact>? {
    let change = { (memory: LearnerMemory) in
      LearnerMemory(enabled: memory.enabled, facts: memory.facts.filter { $0.id != id })
    }

    return await save(change, in: memorySaves, changing: [.memory]) { [api] in
      try await api.deleteMemoryFact(token: $0.bearerToken, factId: id)
    } confirm: { memory, _ in
      change(memory)
    }
  }

  /// Brings `deleted` back. Waits its turn behind the memory's other changes, so the restored fact
  /// stays once they settle. Nil when its learner is gone.
  func undoDeletion(of deleted: MemoryFact) async -> MemoryUndo? {
    let unchanged = { (memory: LearnerMemory) in memory }

    let result = await memorySaves.save(unchanged, invalidating: [.memory]) { [api] in
      try await api.restoreMemoryFact(token: $0.bearerToken, factId: deleted.id)
    } confirm: {
      $0.restoring($1 ?? [])
    }

    switch result {
    case .done(let restored):
      return restored == nil ? .changedSince : .undone
    case .failed:
      return .failed
    case .obsolete, nil:
      return nil
    }
  }

  /// Replaces one About you answer. False when it didn't save.
  func answerProfileQuestion(_ draft: ProfileDraft) async -> Bool {
    guard
      let view = profileQuestions.value?.questions.first(where: { $0.id == draft.question }),
      draft.canSave(view),
      let input = try? JSONDecoder().decode(
        Components.Schemas.ProfileAnswerInput.self,
        from: JSONSerialization.data(withJSONObject: draft.input))
    else {
      return false
    }

    let result = await answers.save { [self] in
      let result = await cache.mutate(
        invalidating: [.goals, .learnerModel, .learningProfile, .memory]
      ) { [api] in
        try await api.answerProfileQuestion(token: $0.bearerToken, input)
      }

      if case .done(let saved) = result {
        profileQuestions.update { questions in
          var questions = questions
          questions.questions = questions.questions.map { $0.id == saved.id ? saved : $0 }
          return questions
        }
      }

      return result
    }

    switch result {
    case .done, .obsolete: return true
    case .failed: return false
    }
  }

  func addSaying(_ text: String) async -> Bool {
    let pending = LearnerSaying(
      createdAt: .now, goalId: nil, id: "new-\(UUID())", source: .settings, text: text)
    let append = { (sayings: [LearnerSaying]) in sayings + [pending] }
    let result = await sayingSaves.save(append, invalidating: [.learningProfile]) {
      [api] in
      try await api.addSaying(text, token: $0.bearerToken)
    } confirm: { sayings, added in
      sayings + [added]
    }
    return saved(result)
  }

  func editSaying(id: String, text: String) async -> Bool {
    let edit = { (sayings: [LearnerSaying]) in
      var sayings = sayings
      if let index = sayings.firstIndex(where: { $0.id == id }) {
        sayings[index].text = text
      }
      return sayings
    }
    let result = await sayingSaves.save(
      edit, invalidating: [.learningProfile, .buddyConversations]
    ) { [api] in
      try await api.editSaying(id: id, text: text, token: $0.bearerToken)
    } confirm: { sayings, edited in
      sayings.map { $0.id == id ? edited : $0 }
    }
    return saved(result)
  }

  func removeSaying(id: String) async -> Bool {
    let remove = { (sayings: [LearnerSaying]) in sayings.filter { $0.id != id } }
    let result = await sayingSaves.save(
      remove, invalidating: [.learningProfile, .buddyConversations]
    ) { [api] in
      try await api.removeSaying(id: id, token: $0.bearerToken)
    } confirm: { sayings, _ in
      remove(sayings)
    }
    return saved(result)
  }

  func exportAccountData() async -> Data? {
    await cache.mutate { try await api.exportAccountData(token: $0.bearerToken) }.value
  }

  private func save<Value: Equatable & Sendable, Reply: Sendable>(
    _ change: @escaping (Value) -> Value,
    in saves: QueuedSaves<Value>,
    changing domains: Set<DataDomain>,
    _ write: @escaping (AuthenticatedSession) async throws -> Reply,
    confirm: @escaping (Value, Reply) -> Value
  ) async -> MutationResult<Reply>? {
    await saves.save(change, invalidating: domains, write, confirm: confirm)
  }
}

/// A queued save's result: false when it failed or couldn't be sent.
private func saved<Reply>(_ result: MutationResult<Reply>?) -> Bool {
  switch result {
  case .done?, .obsolete?: true
  case .failed?, nil: false
  }
}

extension MutationResult {
  fileprivate var value: Value? {
    if case .done(let value) = self { value } else { nil }
  }
}

extension LearnerMemory {
  fileprivate func replacingFact(id: String, _ change: (inout MemoryFact) -> Void) -> LearnerMemory
  {
    var memory = self

    if let index = memory.facts.firstIndex(where: { $0.id == id }) {
      change(&memory.facts[index])
    }

    return memory
  }

  /// Newest first, as the server lists them.
  fileprivate func restoring(_ restored: [MemoryFact]) -> LearnerMemory {
    let restoredIds = Set(restored.map(\.id))
    let facts = facts.filter { !restoredIds.contains($0.id) } + restored
    return LearnerMemory(enabled: enabled, facts: facts.sorted { $0.createdAt > $1.createdAt })
  }
}
