import Foundation

public protocol SessionCredentialStoring {
  func delete() throws
  func read() throws -> String?
  func save(_ token: String) throws
}

public final class InMemorySessionCredentialStore: SessionCredentialStoring {
  private var token: String?

  public init(token: String? = nil) {
    self.token = token
  }

  public func delete() throws {
    token = nil
  }

  public func read() throws -> String? {
    token
  }

  public func save(_ token: String) throws {
    self.token = token
  }
}
