import Foundation

typealias VisibilitySection = PeopleSchema.PageVisibilityInput.SectionPayload

enum PageIssue: Error, Equatable {
  case refused(ids: [String], texts: [String])
  case full, limited, month, picture, expired, wrongCode, email, failed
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

  func send(_ client: Client) async throws -> OwnPage {
    switch self {
    case .details(let value):
      switch try await client.updateOwnPage(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .addInterest(let value):
      switch try await client.addPageInterest(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .removeInterest(let id):
      switch try await client.removePageInterest(path: .init(rowId: id)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .saveInterest(let id, let value):
      switch try await client.savePageInterest(path: .init(rowId: id), body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .addLink(let value):
      switch try await client.addPageLink(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .removeLink(let id):
      switch try await client.removePageLink(path: .init(rowId: id)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .order(let value):
      switch try await client.orderPageRows(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .addProject(let value):
      switch try await client.addPageProject(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .removeProject(let id):
      switch try await client.removePageProject(path: .init(rowId: id)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .saveProject(let id, let value):
      switch try await client.savePageProject(path: .init(rowId: id), body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .addRole(let value):
      switch try await client.addPageRole(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .removeRole(let id):
      switch try await client.removePageRole(path: .init(rowId: id)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .saveRole(let id, let value):
      switch try await client.savePageRole(path: .init(rowId: id), body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .addSkill(let value):
      switch try await client.addPageSkill(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .removeSkill(let id):
      switch try await client.removePageSkill(path: .init(rowId: id)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .saveSkill(let id, let value):
      switch try await client.savePageSkill(path: .init(rowId: id), body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .visibility(let value):
      switch try await client.setPageVisibility(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .removePhoto:
      switch try await client.removePagePhoto() {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    case .photo(let value):
      switch try await client.savePagePhoto(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .removePicture(let id):
      switch try await client.removePageProjectPicture(path: .init(rowId: id)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    case .picture(let id, let value):
      switch try await client.savePageProjectPicture(path: .init(rowId: id), body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .unpublish:
      switch try await client.unpublishOwnPage() {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .forbidden(let response): throw PageIssue(try response.body.json)
      default: throw APIError.unavailable
      }
    case .publish(let value):
      switch try await client.publishOwnPage(body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .conflict(let response): throw PageIssue(try response.body.json)
      case .forbidden(let response): throw PageIssue(try response.body.json)
      case .tooManyRequests, .code402: throw PageIssue.limited
      default: throw APIError.unavailable
      }
    case .prove(let id, let value):
      switch try await client.provePageRole(path: .init(rowId: id), body: .json(value)) {
      case .ok(let response): return try response.body.json.page.value1.supported()
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent(let response): throw PageIssue(try response.body.json)
      case .gone(let response): throw PageIssue(try response.body.json)
      default: throw APIError.unavailable
      }
    }
  }
}
