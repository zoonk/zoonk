import Foundation
import Observation
import OpenAPIRuntime

typealias SkillSitting = Components.Schemas.SkillTest
typealias SkillTarget = Components.Schemas.SkillTestTarget
typealias SkillOption = Components.Schemas.SkillTestOption
typealias SkillOptions = Components.Schemas.SkillTestOptions

enum SkillTestRoute: Hashable {
  case start(SkillChoice, level: String, replacing: String? = nil, generation: String? = nil)
  case sitting(String)
}

enum SkillChoice: Hashable {
  case course(String)
  case language(String)
  case skill(String)

  var query: Operations.ListSkillTests.Input.Query {
    var query = Operations.ListSkillTests.Input.Query(language: OnboardingAPI.language)
    switch self {
    case .course(let id): query.courseId = id
    case .language(let language): query.targetLanguage = language
    case .skill(let id): query.skillId = id
    }
    return query
  }
}

extension SkillTarget {
  var choice: SkillChoice? {
    switch self {
    case .SkillTestTargetCourse(let course): .course(course.courseId)
    case .SkillTestTargetLanguageLevel(let language): .language(language.targetLanguage)
    case .SkillTestTargetUnknown: nil
    }
  }

  var level: String? {
    switch self {
    case .SkillTestTargetCourse(let course):
      CourseLevel(rawValue: course.courseLevel.rawValue)?.rawValue
    case .SkillTestTargetLanguageLevel(let language):
      language.level == .unrecognized ? nil : language.level.rawValue
    case .SkillTestTargetUnknown: nil
    }
  }

  var isLanguage: Bool {
    if case .SkillTestTargetLanguageLevel = self { return true }
    return false
  }

  var levelName: String {
    personSkillLevel(isLanguage ? level : nil, isLanguage ? nil : level) ?? ""
  }

  func name(_ title: String?) -> String {
    if case .language(let code) = choice { return Locale.current.languageTitle(code) }
    return title ?? ""
  }
}

extension SkillOptions {
  func option(at level: String) -> SkillOption? { options.first { $0.target.level == level } }
}

extension SkillOption {
  /// The one with its clock running, or the one they didn't pass, which has what to learn first.
  var sittingID: String? { openId ?? failedId }

  func route(replacing: String?) -> SkillTestRoute? {
    if let sittingID { return .sitting(sittingID) }
    guard let choice = target.choice, let level = target.level else { return nil }
    return .start(choice, level: level, replacing: replacing)
  }
}

enum SkillOpening {
  case opened(SkillSitting)
  case writing(String)
  case refused(VoiceRefusal)
  case later, microphone, failed
}

enum SkillAction {
  case read, resume, talk, finish
  case answer(String, PracticeAnswer, Int)
  case text(String, done: Bool)
}

/// Where the sitting stands after a send. `isSaved` is false for what the server wouldn't take, such
/// as what reached it too late.
struct SkillSent {
  let sitting: SkillSitting
  var isSaved = true
}

extension APIClientFactory {
  func skillTestOptions(_ choice: SkillChoice, token: String) async throws -> SkillOptions {
    try await perform(token: token) { client in
      let answer = try await client.listSkillTests(query: choice.query)
      if case .unauthorized = answer { throw APIError.unauthorized }
      var options = try answer.ok.body.json
      options.options.removeAll { $0.target.level == nil }
      return options
    }
  }

  func skillTest(_ id: String, token: String) async throws -> SkillSitting {
    try await perform(token: token) { client in
      let answer = try await client.getSkillTest(path: .init(skillTestId: id))
      if case .unauthorized = answer { throw APIError.unauthorized }
      return try answer.ok.body.json.supported()
    }
  }
}

/// What the server wouldn't take is out of step with the sitting: a call where nobody was heard, or
/// too few words. Reading it again shows where it stands.
private struct OutOfStep: Error {}

extension APIClientFactory {
  fileprivate func saveSkillTest(
    _ action: SkillAction, id: String, token: String
  ) async throws -> SkillSitting {
    let client = makeClient(token: token) { status, _ in
      if status == 401 { throw APIError.unauthorized }
      if status == 422 { throw OutOfStep() }
    }
    do {
      let next: SkillSitting
      switch action {
      case .read, .finish: throw APIError.unavailable
      case .resume:
        next = try await client.resumeSkillTest(path: .init(skillTestId: id)).ok.body.json
      case .talk:
        next = try await client.submitSkillTestTalk(path: .init(skillTestId: id)).ok.body.json
      case .text(let text, let done):
        next = try await client.submitSkillTestText(
          path: .init(skillTestId: id), body: .json(.init(isDone: done, text: text))
        ).ok.body.json
      case .answer(let item, let answer, let duration):
        let input = Components.Schemas.SkillTestAnswer(
          answer: try PracticeJSON.recode(answer), durationMs: duration, itemId: item)
        next = try await client.answerSkillTest(
          path: .init(skillTestId: id), body: .json(input)
        ).ok.body.json
      }
      return try next.supported()
    } catch let error as ClientError where error.underlyingError is OutOfStep {
      throw error.underlyingError
    } catch {
      throw requestError(from: error)
    }
  }
}

extension SkillSitting {
  func supported() throws -> Self {
    guard target.level != nil, stage != .unrecognized, next?.value1.format != .unrecognized,
      next?.value1.unit?.position != .unrecognized,
      result?.value1.skills.contains(.unrecognized) != true
    else { throw APIError.updateNeeded }
    return self
  }
}

@Observable @MainActor final class SkillTestStore {
  private let clients: APIClientFactory
  private let cache: AppCache
  private let saves: LearnerSaves
  @ObservationIgnored private var choices: [SkillChoice: Resource<SkillOptions>] = [:]

  init(clients: APIClientFactory, cache: AppCache) {
    self.clients = clients
    self.cache = cache
    saves = LearnerSaves(cache: cache)
  }

  func options(_ choice: SkillChoice) -> Resource<SkillOptions> {
    choices.kept(choice) {
      cache.resource(
        audience: .signedIn, domains: [.myPage, .certificates, .userSubscription], maxAge: .zero
      ) {
        [clients] session in
        guard let token = session?.bearerToken else { return nil }
        return try await clients.skillTestOptions(choice, token: token)
      }
    }
  }

  /// For one visit, whose screen keeps it: the next one opening on this one's would show questions
  /// already answered.
  func sitting(_ id: String) -> Resource<SkillSitting> {
    cache.resource(audience: .signedIn, domains: [.userSession], maxAge: .zero) {
      [clients] session in
      guard let token = session?.bearerToken else { return nil }
      return try await clients.skillTest(id, token: token)
    }
  }

  func open(_ option: SkillOption, extra: Bool, replacing: String?) async -> SkillOpening {
    let input = Components.Schemas.SkillTestStart(
      language: OnboardingAPI.language, moreTime: extra, profileSkillId: replacing,
      target: option.target)
    let result: MutationResult<SkillOpening> = await cache.mutate(invalidating: [.allowance]) {
      [clients] session in
      try await clients.perform(token: session.bearerToken) { client in
        switch try await client.startSkillTest(body: .json(input)) {
        case .ok(let answer): return .opened(try answer.body.json.supported())
        case .accepted(let answer): return .writing(try answer.body.json.generationId)
        case .unauthorized: throw APIError.unauthorized
        case .conflict: return .later
        case .code402(let answer):
          return .refused(voiceRefusal(status: 402, error: try? answer.body.json))
        case .forbidden(let answer):
          return .refused(voiceRefusal(status: 403, error: try? answer.body.json))
        case .tooManyRequests(let answer):
          return .refused(voiceRefusal(status: 429, error: try? answer.body.json))
        case .serviceUnavailable(let answer):
          return .refused(voiceRefusal(status: 503, error: try? answer.body.json))
        default: return .failed
        }
      }
    }
    if case .done(let opening) = result { return opening }
    return .failed
  }

  func wait(_ id: String) async throws {
    guard let identity = cache.session.authenticatedSession else { throw APIError.unauthorized }
    try await clients.waitUntilWritten(id: id, token: identity.bearerToken)
    try Task.checkCancellation()
    guard identity == cache.session.authenticatedSession else { throw CancellationError() }
  }

  func send(_ action: SkillAction, id: String) async -> SkillSent? {
    let domains: Set<DataDomain>
    if case .finish = action {
      domains = [.certificates, .myPage, .publicPages, .pageMission]
    } else {
      domains = []
    }
    let result: MutationResult<SkillSent> = await saves.save { [self] in
      await cache.mutate(invalidating: domains) { [clients] session in
        let token = session.bearerToken
        if case .read = action {
          return SkillSent(sitting: try await clients.skillTest(id, token: token))
        }
        if case .finish = action {
          let client = clients.makeStreamingClient(token: token)
          let answer = try await client.finishSkillTest(path: .init(skillTestId: id))
          if case .unauthorized = answer { throw APIError.unauthorized }
          var next = try answer.ok.body.json.supported()
          for _ in 0..<10 where next.stage == .finish {
            try await Task.sleep(for: .seconds(3))
            guard cache.session.authenticatedSession == session else { throw CancellationError() }
            next = try await clients.skillTest(id, token: token)
          }
          return SkillSent(sitting: next)
        }
        do {
          return SkillSent(
            sitting: try await clients.saveSkillTest(action, id: id, token: token))
        } catch is OutOfStep {
          return SkillSent(
            sitting: try await clients.skillTest(id, token: token), isSaved: false)
        }
      }
    }
    if case .done(let next) = result { return next }
    return nil
  }
}
