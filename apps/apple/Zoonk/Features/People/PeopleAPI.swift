import Foundation

typealias PeopleSchema = Components.Schemas
typealias OwnPage = PeopleSchema.OwnPage
typealias Person = PeopleSchema.PublicPerson

enum PeopleList: Hashable {
  case company(String, query: String)
  case product(String, String)
  case job(String, String)
  case search(String)
}

struct PeopleBatch: Equatable {
  var people: [PeopleSchema.PersonSummary]
  let cursor: String?

  init(_ page: PeopleSchema.PeoplePage) {
    people = page.data
    cursor = page.pagination.hasMore ? page.pagination.nextCursor : nil
  }

  init(_ results: PeopleSchema.People) {
    people = results.people
    cursor = nil
  }
}

struct PeopleAPI {
  let clients: APIClientFactory

  func importCV(path: String, token: String) async throws -> Result<String, PageIssue> {
    return try await clients.perform(token: token) { client in
      switch try await client.importPageCv(body: .json(.init(pathname: path))) {
      case .accepted(let response): return .success(try response.body.json.generationId)
      case .unauthorized: throw APIError.unauthorized
      case .tooManyRequests, .code402: return .failure(.limited)
      default: throw APIError.unavailable
      }
    }
  }

  func page(token: String) async throws -> OwnPage {
    try await clients.perform(token: token) { client in
      switch try await client.getOwnPage() {
      case .ok(let response): return try response.body.json.supported()
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func person(_ name: String, token: String?) async throws -> Person {
    try await clients.perform(token: token) { client in
      switch try await client.getPerson(path: .init(username: name)) {
      case .ok(let response): return try response.body.json.supported()
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func list(_ list: PeopleList, cursor: String?, token: String?) async throws -> PeopleBatch {
    try await clients.perform(token: token) { client in
      switch list {
      case .company(let slug, let query):
        return try await PeopleBatch(
          client.listCompanyPeople(
            path: .init(brandSlug: slug),
            query: .init(cursor: cursor, query: query.isEmpty ? nil : query)
          ).ok.body.json)
      case .product(let brand, let product):
        return try await PeopleBatch(
          client.listProductPeople(
            path: .init(brandSlug: brand, productSlug: product), query: .init(cursor: cursor)
          ).ok.body.json)
      case .job(let brand, let job):
        return try await PeopleBatch(
          client.listOpeningPeople(path: .init(brandSlug: brand, openingSlug: job)).ok.body.json)
      case .search(let query):
        return try await PeopleBatch(client.searchPeople(query: .init(query: query)).ok.body.json)
      }
    }
  }

  func interests(token: String) async throws -> [PeopleSchema.InterestSuggestion] {
    try await clients.perform(token: token) { client in
      try await client.listInterestSuggestions().ok.body.json.suggestions.filter {
        $0.verb != .unrecognized
      }
    }
  }

  func domain(token: String) async throws -> PeopleSchema.OwnDomainState {
    try await clients.perform(token: token) { client in
      let result = try await client.getOwnDomain().ok.body.json
      guard result.domain?.state != .unrecognized else { throw APIError.updateNeeded }
      return result
    }
  }

  func following(token: String) async throws -> [PeopleSchema.FollowedPerson] {
    try await clients.perform(token: token) { client in
      try await client.listFollowedPeople().ok.body.json.people.map { person in
        var person = person
        if person.news?.value1.kind == .unrecognized { person.news = nil }
        if person.news?.value1.level == .unrecognized { person.news?.value1.level = nil }
        if person.news?.value1.courseLevel == .unrecognized {
          person.news?.value1.courseLevel = nil
        }
        return person
      }
    }
  }

  func project(_ name: String, id: String, token: String?) async throws
    -> PeopleSchema.PublicProject
  {
    try await clients.perform(token: token) { client in
      switch try await client.getPersonProject(path: .init(username: name, projectId: id)) {
      case .ok(let response):
        var project = try response.body.json
        for index in project.skills.indices {
          if project.skills[index].courseLevel == .unrecognized {
            project.skills[index].courseLevel = nil
          }
          if project.skills[index].level == .unrecognized { project.skills[index].level = nil }
        }
        return project
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func skill(_ name: String, id: String, token: String?) async throws -> PeopleSchema.PublicSkill {
    try await clients.perform(token: token) { client in
      switch try await client.getPersonSkill(path: .init(username: name, skillId: id)) {
      case .ok(let response):
        return try response.body.json.supportedLevels()
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }
}

protocol PageSkill {
  associatedtype Course: RawRepresentable where Course.RawValue == String
  associatedtype Language: RawRepresentable where Language.RawValue == String
  var courseLevel: Course? { get set }
  var level: Language? { get set }
  var name: String? { get }
  var targetLanguage: String? { get }
  var test: PeopleSchema.SkillTestPassed? { get }
  var lessons: PeopleSchema.SkillLessons? { get }
}

extension PeopleSchema.ProfileSkill: PageSkill {}
extension PeopleSchema.OwnSkill: PageSkill {}
extension PeopleSchema.ProjectSkill: PageSkill {}
extension PeopleSchema.PublicSkill: PageSkill {}

extension PageSkill {
  func supportedLevels() -> Self {
    var skill = self
    if level?.rawValue == PeopleSchema.OwnSkill.LevelPayload.unrecognized.rawValue {
      skill.level = nil
    }
    if courseLevel?.rawValue == PeopleSchema.OwnSkill.CourseLevelPayload.unrecognized.rawValue {
      skill.courseLevel = nil
    }
    return skill
  }
}

extension Person {
  func supported() -> Self {
    var page = self
    if belt?.value1.color == .unrecognized { page.belt = nil }
    page.experience.removeAll { $0.kind == .unrecognized }
    page.interests.removeAll { $0.verb == .unrecognized }
    page.skills = skills.map { $0.supportedLevels() }
    return page
  }
}

extension OwnPage {
  func supported() throws -> Self {
    guard state != .unrecognized, photoState != .unrecognized, ageNeeded != .unrecognized,
      !experience.contains(where: { $0.kind == .unrecognized }),
      !interests.contains(where: { $0.verb == .unrecognized })
    else { throw APIError.updateNeeded }
    var page = self
    if removedReason == .unrecognized { page.removedReason = nil }
    if belt?.value1.color == .unrecognized { page.belt = nil }
    if addresses?.siteState == .unrecognized { page.addresses = nil }
    page.skills = skills.map { $0.supportedLevels() }
    return page
  }
}
