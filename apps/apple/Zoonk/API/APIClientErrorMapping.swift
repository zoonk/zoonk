import Foundation
import HTTPTypes
import OpenAPIRuntime
import ZoonkCore

extension APIClientFactory {
  func perform<Output: Sendable>(
    token: String?,
    sendingNull keys: [String] = [],
    body: Data? = nil,
    headers: HTTPFields = [:],
    operation: (Client) async throws -> Output
  ) async throws -> Output {
    do {
      return try await operation(
        makeClient(token: token, sendingNull: keys, body: body, headers: headers))
    } catch {
      throw apiError(from: error)
    }
  }
}

/// Unwraps `OpenAPIRuntime.ClientError` before delegating to `ZoonkCore.apiError(from:)`, so
/// transport cancellations and network errors keep their meaning across every API client.
func apiError(from error: Error) -> Error {
  if let clientError = error as? ClientError {
    return apiError(from: clientError.underlyingError)
  }

  return ZoonkCore.apiError(from: error)
}
