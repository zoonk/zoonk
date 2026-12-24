import Foundation

struct BrandRequestsAPI: Sendable {
  let clients: APIClientFactory

  /// `replacing` is the person's earlier request this one corrects.
  func send(
    _ words: String, files: [BrandRequest.File], to brandSlug: String, replacing: BrandRequest?,
    token: String
  ) async throws -> BrandRequest {
    let output = try await clients.perform(token: token) { client in
      try await client.createBrandRequest(
        path: .init(brandSlug: brandSlug),
        body: .json(
          .init(
            language: OnboardingAPI.language, replacing: replacing?.id,
            sourceIds: files.isEmpty ? nil : files.map(\.id), timeZone: TimeZone.current.identifier,
            words: words.isEmpty ? nil : words)))
    }

    switch output {
    case .created(let response): return BrandRequest(try response.body.json)
    case .accepted(let response): return BrandRequest(try response.body.json)
    case .code402(let response): throw OnboardingAPI.error(try response.body.json)
    case .forbidden(let response): throw OnboardingAPI.error(try response.body.json)
    case .unprocessableContent(let response): throw OnboardingAPI.error(try response.body.json)
    case .tooManyRequests(let response): throw OnboardingAPI.error(try response.body.json)
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    default: throw APIError.unavailable
    }
  }

  func read(id: String, token: String) async throws -> BrandRequest {
    try await clients.perform(token: token) { client in
      switch try await client.getBrandRequest(path: .init(requestId: id)) {
      case .ok(let response): return BrandRequest(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func readAgain(id: String, token: String) async throws -> BrandRequest {
    let output = try await clients.perform(token: token) { client in
      try await client.createBrandRequestGeneration(path: .init(requestId: id))
    }

    switch output {
    case .ok(let response): return BrandRequest(try response.body.json)
    case .accepted(let response): return BrandRequest(try response.body.json)
    case .code402(let response): throw OnboardingAPI.error(try response.body.json)
    case .forbidden(let response): throw OnboardingAPI.error(try response.body.json)
    case .tooManyRequests(let response): throw OnboardingAPI.error(try response.body.json)
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    default: throw APIError.unavailable
    }
  }

  /// `agreed` once the person accepted what the company sees.
  func start(id: String, agreed: Bool, token: String) async throws -> BrandPlanStart {
    let output = try await clients.perform(token: token) { client in
      try await client.createBrandRequestGoal(
        path: .init(requestId: id), body: .json(.init(agreed: agreed ? true : nil)))
    }

    switch output {
    case .ok(let response): return .started(goalID: try response.body.json.goalId)
    case .created(let response): return .started(goalID: try response.body.json.goalId)
    case .conflict(let response) where try response.body.json.error.code == "CONSENT_NEEDED":
      return .consentNeeded
    case .forbidden(let response): throw OnboardingAPI.error(try response.body.json)
    case .tooManyRequests(let response): throw OnboardingAPI.error(try response.body.json)
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    default: throw APIError.unavailable
    }
  }
}

extension BrandRequestsAPI {
  func prepare(for jobSlug: String, at brandSlug: String, agreed: Bool, token: String)
    async throws -> BrandPlanStart
  {
    let output = try await clients.perform(token: token) { client in
      try await client.createBrandOpeningGoal(
        path: .init(brandSlug: brandSlug, openingSlug: jobSlug),
        body: .json(
          .init(
            agreed: agreed ? true : nil, language: OnboardingAPI.language,
            timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .ok(let response): return .started(goalID: try response.body.json.goalId)
    case .created(let response): return .started(goalID: try response.body.json.goalId)
    case .code402(let response) where try response.body.json.error.code == "PLUS_REQUIRED":
      return .subscriptionNeeded
    case .conflict(let response) where try response.body.json.error.code == "OPENING_CLOSED":
      return .jobClosed
    case .conflict(let response) where try response.body.json.error.code == "CONSENT_NEEDED":
      return .consentNeeded
    case .forbidden(let response): throw OnboardingAPI.error(try response.body.json)
    case .tooManyRequests(let response): throw OnboardingAPI.error(try response.body.json)
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    default: throw APIError.unavailable
    }
  }
}

extension BrandRequestsAPI {
  func startCourse(_ id: BrandCourse.ID, at brandSlug: String, agreed: Bool, token: String)
    async throws -> BrandPlanStart
  {
    let output = try await clients.perform(token: token) { client in
      try await client.createBrandCourseGoal(
        path: .init(brandSlug: brandSlug, courseId: id),
        body: .json(
          .init(
            agreed: agreed ? true : nil, language: OnboardingAPI.language,
            timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .ok(let response): return .started(goalID: try response.body.json.goalId)
    case .created(let response): return .started(goalID: try response.body.json.goalId)
    case .conflict(let response) where try response.body.json.error.code == "CONSENT_NEEDED":
      return .consentNeeded
    case .notFound: return .courseGone
    case .forbidden(let response): throw OnboardingAPI.error(try response.body.json)
    case .tooManyRequests(let response): throw OnboardingAPI.error(try response.body.json)
    case .unauthorized: throw APIError.unauthorized
    default: throw APIError.unavailable
    }
  }
}

extension BrandRequest {
  fileprivate init(_ request: Components.Schemas.BrandRequest) {
    self.init(
      id: request.id,
      company: Brand(
        id: request.company.slug, slug: request.company.slug, name: request.company.name,
        kind: .company, logoURL: request.company.logo.flatMap(URL.init(string:)),
        color: request.company.color.flatMap(BrandColor.init(hex:)),
        domain: request.company.domain),
      status: Status(request.status), words: request.words, need: request.need,
      fileLine: request.fileLine,
      files: request.files.map { File(id: $0.id, isPhoto: $0.kind == .photo) },
      products: request.products.map {
        Product(
          id: $0.id, name: $0.name, line: $0.line, imageURL: $0.imageUrl.flatMap(URL.init(string:)))
      },
      generationID: request.generationId)
  }
}

extension BrandRequest.Status {
  fileprivate init(_ status: Components.Schemas.BrandRequest.StatusPayload) {
    self =
      switch status {
      case .beyond: .beyond
      case .helps: .helps
      case .reading: .reading
      case .unclear: .unclear
      case .unsafe: .unsafe
      case .failed: .failed
      case .unrecognized: .unrecognized
      }
  }
}
