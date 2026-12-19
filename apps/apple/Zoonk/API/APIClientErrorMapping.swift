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
      throw requestError(from: error)
    }
  }
}

/// Only the client, transport and coding failures belong to the request. Feature refusals
/// stay typed until the feature handles them, before the cache's APIError boundary.
func requestError(from error: Error) -> Error {
  if error is ClientError || error is URLError || error is DecodingError || error is EncodingError {
    return apiError(from: error)
  }
  return error
}

/// Unwraps `OpenAPIRuntime.ClientError` before delegating to `ZoonkCore.apiError(from:)`, so
/// transport cancellations and network errors keep their meaning across every API client.
func apiError(from error: Error) -> Error {
  if let clientError = error as? ClientError {
    FailedRequests.shared.heard(clientError)
    return apiError(from: clientError.underlyingError)
  }

  return ZoonkCore.apiError(from: error)
}
