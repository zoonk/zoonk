import Foundation

enum AppLink: Equatable {
  case tab(AppTab)
  case stage(Int)
  case route(AppRoute)
  case block(blockId: String)
  case sheet(AppSheet)
  case buddy(BuddyRequest)

  /// Mirrors `SUPPORTED_LOCALES` in `@zoonk/utils/locale`, which main prefixes its paths with.
  private static let localePrefixes: Set<String> = [
    "de", "en", "es", "fr", "it", "ja", "ko", "pl", "pt", "tr",
  ]

  init?(url: URL) {
    guard url.scheme == "https" || url.scheme == "http" else {
      return nil
    }

    var components = url.pathComponents.filter { $0 != "/" }

    if let first = components.first, Self.localePrefixes.contains(first) {
      components.removeFirst()
    }

    let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []

    guard let link = Self.link(for: components, query: query) else {
      return nil
    }

    self = link
  }

  private static func link(for path: [String], query: [URLQueryItem]) -> AppLink? {
    func value(_ name: String) -> String? {
      query.first { $0.name == name }?.value.flatMap { $0.isEmpty ? nil : $0 }
    }

    if path.first == "skill-test" {
      if path.count == 2 { return .route(.skillTest(.sitting(path[1]))) }
      guard path.count == 1, let level = value("level") else { return nil }
      let choice: SkillChoice
      if let id = value("course"), value("language") == nil, level != "overview" {
        choice = .course(id)
      } else if let language = value("language"), value("course") == nil {
        choice = .language(language)
      } else {
        return nil
      }
      return .route(
        .skillTest(
          .start(choice, level: level, replacing: value("skill"), generation: value("run"))))
    }

    if let first = path.first, first == "page" || first.hasPrefix("@") {
      if path == ["page", "domain"] { return .route(.ownDomain) }
      let name = String(first.dropFirst())
      guard first == "page" || UsernameStatus.isWellFormed(name.lowercased()) else { return nil }
      if path.count == 3 {
        if first == "page" {
          switch path[1] {
          case "projects": return .route(.ownProject(path[2]))
          case "skills": return .route(.ownPage(tab: .skills, skill: path[2]))
          default: return nil
          }
        }
        let item = PeopleStore.Item(name: name.lowercased(), id: path[2])
        switch path[1] {
        case "projects": return .route(.personProject(item))
        case "skills": return .route(.personSkill(item))
        default: return nil
        }
      }
      let tab = path.dropFirst().first.flatMap(PersonTab.init(rawValue:))
      guard path.count == 1 || (path.count == 2 && tab != nil) else { return nil }
      if first == "page" {
        return .route(
          .ownPage(tab: tab ?? .experience, step: value("do").flatMap(PageStep.init(rawValue:))))
      }
      return .route(.person(name.lowercased(), tab: tab))
    }

    if path.count == 3, path[0] == "b", let tab = BrandTab(rawValue: path[2]), tab != .lessons {
      return .route(.brand(slug: path[1], tab: tab))
    }
    if path.count == 5, path[0] == "b", path[2] == "products",
      let tab = ProductTab(rawValue: path[4]), tab != .lessons
    {
      return .route(.product(slug: path[3], brandSlug: path[1], tab: tab))
    }
    if path.count == 5, path[0] == "b", path[2] == "lessons", let place = Int(path[4]), place > 0 {
      return .route(
        .companyLesson(
          CompanyLessonPlace(brandSlug: path[1], courseSlug: path[3], place: place)))
    }
    if path.count == 4, path[0] == "b" {
      switch path[2] {
      case "products": return .route(.product(slug: path[3], brandSlug: path[1]))
      case "topics": return .route(.brand(slug: path[1], topic: path[3]))
      case "courses": return .route(.companyCourse(slug: path[3], brandSlug: path[1]))
      case "lessons":
        return .route(
          .companyLesson(CompanyLessonPlace(brandSlug: path[1], courseSlug: path[3])))
      case "jobs": return .route(.job(slug: path[3], brandSlug: path[1]))
      default: break
      }
    }

    let session = value("session")

    let paddedPath = path + Array(repeating: "", count: max(0, 3 - path.count))

    switch (path.count, paddedPath[0], paddedPath[1], paddedPath[2]) {
    case (1, "learn", _, _), (1, "today", _, _):
      if let id = value("stage").flatMap(Int.init), id > 0 { return .stage(id) }
      return .tab(.learn)
    case (1, "practice", _, _): return .tab(.practice)
    case (1, "plan", _, _):
      return value("focus") == "choose"
        ? .sheet(.chooseFocus(goalId: value("goal")))
        : .route(.stages(chapters: value("focus") == "chapters"))
    case (1, "buddy", _, _): return value("ask").map { .buddy(.new(ask: $0)) } ?? .tab(.buddy)
    case (1, "stats", _, _): return .route(.statistics())
    case (1, "courses", _, _): return .route(.catalog)
    case (1, "mind-maps", _, _): return .route(.mindMaps())
    case (1, "brands", _, _), (1, "following", _, _): return .route(.brands)
    case (2, "b", let slug, _): return .route(.brand(slug: slug))
    case (1, "exam", _, _): return .route(.exam(speaking: value("section") == "speaking"))
    case (1, "mistakes", _, _): return .route(.mistakes)
    case (1, "lessons", _, _): return .route(.lessons(saved: value("tab") == "saved"))
    case (1, "completed-lessons", _, _): return .route(.lessons())
    case (1, "saved-lessons", _, _): return .route(.lessons(saved: true))
    case (1, "call", _, _):
      func id(_ key: String) -> String? {
        guard let id = value(key), UUID(uuidString: id) != nil else { return nil }
        return id
      }
      let goal = id("goalId")
      guard value("goalId") == nil || goal != nil else { return nil }
      switch value("kind") {
      case "practice":
        guard let chapter = id("chapterId") else { return nil }
        return .route(.call(.practice(chapterId: chapter, goalId: goal)))
      case "personal":
        guard let goal, value("scenarioId") == nil || id("scenarioId") != nil else { return nil }
        return .route(.call(.personal(goalId: goal, scenarioId: id("scenarioId"))))
      case "speakingMock":
        guard let goal else { return nil }
        return .route(.call(.speakingMock(goalId: goal)))
      case "examSpeaking":
        guard let goal, let task = value("task") else { return nil }
        return .route(.call(.examSpeaking(goalId: goal, task: task)))
      case "checkpoint":
        guard let block = id("blockId") else { return nil }
        return .route(.checkpoint(blockId: block))
      default: return nil
      }
    case (1, "speaking", _, _): return .route(.speaking)
    case (2, "speaking", "exam", _): return .route(.speakingExam)
    case (2, "speaking", "calls", _): return .route(.speakingCalls)
    case (2, "buddy", "earlier-questions", _): return .tab(.buddy)
    case (2, "buddy", "new", _): return .buddy(.new(ask: value("ask")))
    case (2, "buddy", let conversationId, _):
      return UUID(uuidString: conversationId).map { _ in .buddy(.conversation(id: conversationId)) }
    case (2, "mock", "new", _): return .route(.mockChooser)
    case (2, "plan", let subjectKey, _): return .route(.subject(subjectKey: subjectKey))
    // Main's study page reads the active goal's maps, which the Mind maps page studies.
    case (2, "mind-maps", "study", _): return .route(.mindMaps())
    case (2, "mind-maps", let id, _):
      return UUID(uuidString: id).map { _ in .route(.ownMindMap(id: id.lowercased())) }
    case (2, "map", let slug, _): return .route(.publicMindMap(slug: slug))
    case (2, "m", let code, _): return .route(.sharedMindMap(code: code))
    case (3, "content", "chapters", let chapterId): return .route(.chapter(chapterId: chapterId))
    case (3, "content", "units", let chapterId): return .route(.languageUnit(chapterId: chapterId))
    case (1, "session", _, _): return value("block").map { .block(blockId: $0) } ?? .route(.session)
    case (1, "collection", _, _): return .route(.collection)
    case (2, "learn", let lessonId, _):
      // A lesson linked as a stop of a goal is started with it, never on its own.
      if let goal = value("goal"), let stop = value("stop") {
        return .route(
          .lesson(lessonId: lessonId, stop: StopPlace(goalID: goal, stopKey: stop)))
      }

      guard !query.contains(where: { ["goal", "stop"].contains($0.name) }),
        value("block") != nil || !query.contains(where: { $0.name == "block" })
      else {
        return nil
      }

      return .route(
        .lesson(
          lessonId: lessonId, sessionId: session, blockId: value("block"),
          firstAnswer: value("answer")))
    case (2, "mistakes", "practice", _):
      return .route(
        .mistakePractice(
          MistakePracticeScope(
            skillId: value("skill"), blockId: value("blockId"), mockId: value("mockId"))))
    case (2, "pattern", _, _): return .route(.mistakes)
    case (2, "test-out", let testOutId, _):
      return .route(.testOut(.sitting(id: testOutId)))
    case (1, "focus-test", _, _):
      return .route(.focusTest(goalId: value("goal")))
    case (1, "placement-test", _, _):
      return value("goal").map { .route(.placementTest(goalId: $0)) }
    case (1, "level-test", _, _):
      return value("goal").map {
        .route(.levelTest(goalId: $0, testOutFirst: value("testOut") == "1"))
      }
    case (2, "challenge", let planItemId, _):
      return .route(.challenge(planItemId: planItemId, sessionId: session))
    case (2, "checkpoint", let blockId, _):
      return .route(.checkpoint(blockId: blockId, sessionId: session))
    case (2, "essay", let blockId, _): return .route(.essay(blockId: blockId))
    case (3, "essay", "answers", let attemptId): return .route(.writingAnswer(attemptId: attemptId))
    case (2, "mock", let blockId, _): return .route(.mock(blockId: blockId, sessionId: session))
    case (1, "pronunciation", _, _): return .route(.pronunciation(goalId: value("goal")))
    case (2, "conversation", let conversationId, _):
      return .route(.conversation(conversationId: conversationId))
    case (1, "start", _, _): return .route(.startGoal(goal: value("goal"), draftId: value("draft")))
    case (3, "start", "course", let courseId):
      return .route(
        .courseStart(courseId: courseId, chapterId: value("chapter"), job: value("job")))
    case (2, "start", let goalId, _):
      return .route(.goalSetup(goalId: goalId, tailor: value("tailor") == "true"))
    case (2, "explain", let goalId, _): return .route(.explain(goalId: goalId))
    case (2, "plan-link", let planId, _): return .route(.planLink(planId: planId))
    case (1, "settings", _, _): return .sheet(.account())
    // The last two are pages it took over, which saved links still name.
    case (2, "settings", "about-you", _), (2, "settings", "how-you-learn", _),
      (2, "settings", "memory", _):
      return .sheet(.account(.aboutYou))
    case (2, "settings", "reminders", _): return .sheet(.account(.reminders))
    case (2, "settings", "appearance", _): return .sheet(.account(.preferences))
    case (1, "profile", _, _): return .sheet(.account(.profile))
    case (1, "subscription", _, _): return .sheet(.subscription)
    case (1, "support", _, _): return .sheet(.feedback(screen: "support"))
    default: return nil
    }
  }
}
