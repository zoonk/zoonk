import Foundation

/// What a person brought to a company from its page here, as it stands.
struct BrandRequest: Equatable, Identifiable, Sendable {
  enum Status: Equatable, Sendable {
    /// Nothing the company makes helps with it.
    case beyond
    case failed
    case helps
    case reading
    case unclear
    /// Added after this version came out: it can't show what the request came to, only what was sent.
    case unrecognized
    case unsafe
  }

  struct Product: Equatable, Identifiable, Sendable {
    let id: String
    let name: String
    /// Why it helps.
    let line: String
    let imageURL: URL?
  }

  struct File: Hashable, Sendable {
    let id: String
    let isPhoto: Bool
  }

  let id: String
  let company: Brand
  var status: Status
  let words: String
  /// What the person wants to get done, in general words.
  let need: String?
  /// The one thing in the person's files that matters most for the need.
  let fileLine: String?
  let files: [File]
  let products: [Product]
  /// The run reading it.
  let generationID: String?
}

/// What starts a request's screen: words just sent from a company's page, or a request made before.
enum BrandAsk: Hashable {
  case request(id: String)
  case send(brandSlug: String, words: String, files: [BrandRequest.File])
}

enum BrandPlanStart: Equatable, Sendable {
  /// The company sees who learns with it, and the person hasn't accepted that yet.
  case consentNeeded
  case started(goalID: String)
  /// The company took the course off its page meanwhile.
  case courseGone
  /// The company closed the job meanwhile.
  case jobClosed
  /// The company doesn't pay for this job's plans, so it takes the person's own subscription.
  case subscriptionNeeded
}
