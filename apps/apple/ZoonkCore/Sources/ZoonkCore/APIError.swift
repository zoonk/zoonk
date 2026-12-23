import Foundation

public enum APIError: Error, Equatable, Sendable {
  case network
  case notFound
  case unauthorized
  case unavailable
  /// The answer needs a value this version doesn't know.
  case updateNeeded
}

/// A cancelled request stays a `CancellationError`, so it's never shown as a failure.
public func apiError(from error: Error) -> Error {
  if let error = error as? APIError {
    return error
  }

  if isRequestCancellation(error) {
    return CancellationError()
  }

  if error is UnsupportedAPIEnum {
    return APIError.updateNeeded
  }

  return isNetworkError(error) ? APIError.network : APIError.unavailable
}

private func isRequestCancellation(_ error: Error) -> Bool {
  if error is CancellationError {
    return true
  }

  if let urlError = error as? URLError {
    return urlError.code == .cancelled
  }

  return false
}

private func isNetworkError(_ error: Error) -> Bool {
  error is URLError
}
