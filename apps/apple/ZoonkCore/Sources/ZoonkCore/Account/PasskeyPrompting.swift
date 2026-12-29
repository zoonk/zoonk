public enum PasskeyPromptError: Error, Equatable, Sendable {
  case alreadyAdded
  case canceled
  case failed
}

/// The device's passkey prompt over one screen. Requests and responses are WebAuthn's own JSON, as
/// the server writes and reads it. A canceled task closes the prompt.
@MainActor
public protocol PasskeyPrompting {
  /// Whether the device has a passcode or biometrics, which a passkey needs.
  var canCreate: Bool { get }
  /// What people call this device, such as "iPhone".
  var deviceName: String { get }

  func create(requestJson: String) async throws(PasskeyPromptError) -> String
  /// `onlyIfHere` cancels without showing anything to someone with no passkey on this device.
  func sign(requestJson: String, onlyIfHere: Bool) async throws(PasskeyPromptError) -> String
  /// Stops the device from offering the passkey that gave this answer.
  func forget(requestJson: String, responseJson: String)
}
