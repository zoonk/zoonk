import Foundation
import OpenAPIRuntime

typealias VisibilitySection = PeopleSchema.PageVisibilityInput.SectionPayload

enum PageIssue: Error, Equatable {
  case refused(ids: [String], texts: [String])
  case full, limited, month, picture, expired, wrongCode, email, failed, switchNotSaved,
    stillPrivate
  case tooYoung(String)

  init(_ error: PeopleSchema._Error) {
    struct Details: Decodable {
      let adultOn: String?
      let ids: [String]?
      let texts: [String]?
    }
    let details = error.error.details.flatMap { try? JSONEncoder().encode($0) }.flatMap {
      try? JSONDecoder().decode(Details.self, from: $0)
    }
    switch error.error.code {
    case "TOO_YOUNG": self = .tooYoung(details?.adultOn ?? "")
    case "BIRTH_MONTH_REQUIRED": self = .month
    case "WORDS_REFUSED": self = .refused(ids: details?.ids ?? [], texts: details?.texts ?? [])
    case "PAGE_FULL": self = .full
    case "PICTURE_REFUSED", "PICTURE_UNREADABLE": self = .picture
    case "NOT_A_WORK_EMAIL": self = .email
    case "CODE_EXPIRED": self = .expired
    case "CODE_WRONG": self = .wrongCode
    default: self = .failed
    }
  }
}

enum PageEdit: Sendable {
  case details(PeopleSchema.PageDetailsInput)
  case addInterest(PeopleSchema.NewPageInterest)
  case removeInterest(String)
  case saveInterest(String, PeopleSchema.PageInterestInput)
  case addLink(PeopleSchema.NewPageLink)
  case removeLink(String)
  case order(PeopleSchema.PageOrderInput)
  case addProject(PeopleSchema.NewPageProject)
  case removeProject(String)
  case saveProject(String, PeopleSchema.PageProjectInput)
  case addRole(PeopleSchema.NewPageRole)
  case removeRole(String)
  case saveRole(String, PeopleSchema.PageRoleInput)
  case addSkill(PeopleSchema.NewPageSkill)
  case removeSkill(String)
  case saveSkill(String, PeopleSchema.PageSkillInput)
  case visibility(PeopleSchema.PageVisibilityInput)
  case removePhoto
  case photo(PeopleSchema.PagePictureInput)
  case removePicture(String)
  case picture(String, PeopleSchema.PagePictureInput)
  case unpublish
  case publish(PeopleSchema.PagePublicationInput)
  case prove(String, PeopleSchema.WorkEmailProofInput)

  /// The page with this switch moved, as the server answers once it takes it.
  func moving(_ page: OwnPage) -> OwnPage {
    var page = page
    switch self {
    case .details(let input):
      if let shown = input.showsPhoto { page.photoState = shown ? .shown : .hidden }
      page.showsBelt = input.showsBelt ?? page.showsBelt
      page.showsPlace = input.showsPlace ?? page.showsPlace
      page.isSearchable = input.isSearchable ?? page.isSearchable
    case .visibility(let input):
      func show<Row>(
        _ rows: inout [Row], _ id: KeyPath<Row, String>, _ isShown: WritableKeyPath<Row, Bool>
      ) {
        for index in rows.indices where rows[index][keyPath: id] == input.id {
          rows[index][keyPath: isShown] = input.isShown
        }
      }
      switch input.section {
      case .roles:
        for place in page.experience.indices {
          show(&page.experience[place].roles, \.id, \.isShown)
        }
      case .projects: show(&page.projects, \.id, \.isShown)
      case .skills: show(&page.skills, \.id, \.isShown)
      case .links: show(&page.links, \.id, \.isShown)
      case .interests:
        show(&page.interests, \.id, \.isShown)
        for index in page.interests.indices where page.interests[index].id == input.id {
          if let named = input.isOnProductPage { page.interests[index].isOnProductPage = named }
        }
      }
    default: break
    }
    return page
  }

  func send(_ clients: APIClientFactory, token: String) async throws -> OwnPage {
    let client = clients.makeClient(token: token) { status, error in
      switch status {
      case 401: throw APIError.unauthorized
      case 402, 429: throw PageIssue.limited
      case 403, 409, 410, 422:
        if let error { throw PageIssue(error) }
      default: break
      }
    }
    do {
      return try await change(client).page.value1.supported()
    } catch let error as ClientError where error.underlyingError is PageIssue {
      throw error.underlyingError
    } catch {
      throw requestError(from: error)
    }
  }

  private func change(_ client: Client) async throws -> PeopleSchema.OwnPageChange {
    switch self {
    case .details(let value): try await client.updateOwnPage(body: .json(value)).ok.body.json
    case .addInterest(let value): try await client.addPageInterest(body: .json(value)).ok.body.json
    case .removeInterest(let id):
      try await client.removePageInterest(path: .init(rowId: id)).ok.body.json
    case .saveInterest(let id, let value):
      try await client.savePageInterest(path: .init(rowId: id), body: .json(value)).ok.body.json
    case .addLink(let value): try await client.addPageLink(body: .json(value)).ok.body.json
    case .removeLink(let id): try await client.removePageLink(path: .init(rowId: id)).ok.body.json
    case .order(let value): try await client.orderPageRows(body: .json(value)).ok.body.json
    case .addProject(let value): try await client.addPageProject(body: .json(value)).ok.body.json
    case .removeProject(let id):
      try await client.removePageProject(path: .init(rowId: id)).ok.body.json
    case .saveProject(let id, let value):
      try await client.savePageProject(path: .init(rowId: id), body: .json(value)).ok.body.json
    case .addRole(let value): try await client.addPageRole(body: .json(value)).ok.body.json
    case .removeRole(let id): try await client.removePageRole(path: .init(rowId: id)).ok.body.json
    case .saveRole(let id, let value):
      try await client.savePageRole(path: .init(rowId: id), body: .json(value)).ok.body.json
    case .addSkill(let value): try await client.addPageSkill(body: .json(value)).ok.body.json
    case .removeSkill(let id): try await client.removePageSkill(path: .init(rowId: id)).ok.body.json
    case .saveSkill(let id, let value):
      try await client.savePageSkill(path: .init(rowId: id), body: .json(value)).ok.body.json
    case .visibility(let value): try await client.setPageVisibility(body: .json(value)).ok.body.json
    case .removePhoto: try await client.removePagePhoto().ok.body.json
    case .photo(let value): try await client.savePagePhoto(body: .json(value)).ok.body.json
    case .removePicture(let id):
      try await client.removePageProjectPicture(path: .init(rowId: id)).ok.body.json
    case .picture(let id, let value):
      try await client.savePageProjectPicture(path: .init(rowId: id), body: .json(value)).ok.body
        .json
    case .unpublish: try await client.unpublishOwnPage().ok.body.json
    case .publish(let value): try await client.publishOwnPage(body: .json(value)).ok.body.json
    case .prove(let id, let value):
      try await client.provePageRole(path: .init(rowId: id), body: .json(value)).ok.body.json
    }
  }
}
