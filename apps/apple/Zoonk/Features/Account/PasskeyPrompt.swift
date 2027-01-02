import AuthenticationServices
import LocalAuthentication
import UIKit

@MainActor
final class PasskeyPrompt: PasskeyPrompting {
  let presenter = PresentingContext()

  var canCreate: Bool {
    LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
  }

  var deviceName: String {
    ProcessInfo.processInfo.isiOSAppOnMac ? "Mac" : UIDevice.current.model
  }

  func create(requestJson: String) async throws(PasskeyPromptError) -> String {
    let options: CreationOptions = try read(requestJson)
    let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(
      relyingPartyIdentifier: options.rp.id)
    let request = provider.createCredentialRegistrationRequest(
      challenge: options.challenge.data, name: options.user.name, userID: options.user.id.data)
    request.displayName = options.user.displayName
    request.userVerificationPreference = .required
    request.excludedCredentials = (options.excludeCredentials ?? []).map(\.descriptor)

    guard
      let passkey = try await authorize(request)
        as? ASAuthorizationPlatformPublicKeyCredentialRegistration,
      let attestation = passkey.rawAttestationObject
    else {
      throw .failed
    }

    return try write(
      PasskeyResponse(
        id: Base64URL(data: passkey.credentialID),
        attachment: passkey.attachment,
        response: .init(
          attestationObject: Base64URL(data: attestation),
          clientDataJSON: Base64URL(data: passkey.rawClientDataJSON),
          transports: ["hybrid", "internal"])))
  }

  func sign(requestJson: String, onlyIfHere: Bool) async throws(PasskeyPromptError) -> String {
    let options: SigningOptions = try read(requestJson)
    let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(
      relyingPartyIdentifier: options.rpId)
    let request = provider.createCredentialAssertionRequest(challenge: options.challenge.data)
    request.userVerificationPreference = .required
    request.allowedCredentials = (options.allowCredentials ?? []).map(\.descriptor)

    guard
      let passkey = try await authorize(
        request, options: onlyIfHere ? .preferImmediatelyAvailableCredentials : [])
        as? ASAuthorizationPlatformPublicKeyCredentialAssertion
    else {
      throw .failed
    }

    return try write(
      PasskeyResponse(
        id: Base64URL(data: passkey.credentialID),
        attachment: passkey.attachment,
        response: .init(
          authenticatorData: Base64URL(data: passkey.rawAuthenticatorData),
          clientDataJSON: Base64URL(data: passkey.rawClientDataJSON),
          signature: Base64URL(data: passkey.signature),
          userHandle: passkey.userID.isEmpty ? nil : Base64URL(data: passkey.userID))))
  }

  func forget(_ passkey: DeletedPasskey) {
    guard let credentialID = Base64URL(passkey.credentialId)?.data else {
      return
    }

    Task {
      if #available(iOS 26.2, *) {
        try? await ASCredentialDataManager().reportUnknownPublicKeyCredential(
          relyingPartyIdentifier: passkey.rpId, credentialID: credentialID)
      } else {
        try? await ASCredentialUpdater().reportUnknownPublicKeyCredential(
          relyingPartyIdentifier: passkey.rpId, credentialID: credentialID)
      }
    }
  }

  private func authorize(
    _ request: ASAuthorizationRequest, options: ASAuthorizationController.RequestOptions = []
  ) async throws(PasskeyPromptError) -> any ASAuthorizationCredential {
    guard let window = presenter.viewController?.viewIfLoaded?.window else {
      throw .failed
    }

    let wasActive = window.windowScene?.activationState == .foregroundActive
    let authorization = PasskeyAuthorization(request, over: window)
    await withTaskCancellationHandler {
      await authorization.perform(options)
    } onCancel: {
      Task { @MainActor in
        authorization.cancel()
      }
    }

    switch authorization.result {
    case .success(let credential):
      return credential
    case .failure(let error):
      switch (error as? ASAuthorizationError)?.code {
      case .canceled:
        throw .canceled
      case .matchedExcludedCredential:
        throw .alreadyAdded
      default:
        // iOS doesn't open its sheet in Guided Access, and gives no words for it.
        if UIAccessibility.isGuidedAccessEnabled,
          (error as NSError).localizedFailureReason == nil
        {
          throw .guidedAccess
        }

        // The page's own offer fails in silence, and a later failure would take its cause for its own.
        if !options.contains(.preferImmediatelyAvailableCredentials) {
          FailedRequests.shared.heard(
            .passkey, error,
            reason: PasskeyRefusal.reason(
              for: error, state: PasskeyRefusal.state(wasActive: wasActive)))
        }
        throw .failed
      }
    }
  }

  private func read<Value: Decodable>(_ json: String) throws(PasskeyPromptError) -> Value {
    do {
      return try JSONDecoder().decode(Value.self, from: Data(json.utf8))
    } catch {
      throw .failed
    }
  }

  private func write(_ response: PasskeyResponse) throws(PasskeyPromptError) -> String {
    do {
      return String(decoding: try JSONEncoder().encode(response), as: UTF8.self)
    } catch {
      throw .failed
    }
  }
}

/// iOS gives its refusals one code, so a report says what else tells them apart: iOS's words when
/// they're listed here (others could name the account), and the device's state.
enum PasskeyRefusal {
  private static let known = [
    // The device has no copy of the address's `apple-app-site-association`, which iOS gets from
    // Apple: the app was just installed, the network blocks Apple's server, or the file is gone.
    "Unable to verify webcredentials association",
    // The app was just installed, or the file doesn't list it.
    "is not associated with domain",
    "Request already in progress",
  ]

  /// What can keep iOS from opening its own sheet, a refusal it gives no words for.
  @MainActor
  static func state(wasActive: Bool) -> [String] {
    var passcode: NSError?
    _ = LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: &passcode)

    return [
      wasActive ? nil : "app not active",
      (passcode as? LAError)?.code == .passcodeNotSet ? "no passcode" : nil,
    ].compactMap(\.self)
  }

  static func reason(for error: any Error, state: [String]) -> String {
    let error = error as NSError
    let words = error.localizedFailureReason.map { words in
      known.first(where: words.contains) ?? "unrecognized"
    }
    let underlying = error.underlyingErrors.map { error in
      let error = error as NSError
      return "\(error.domain) \(error.code)"
    }

    return ([words ?? "no reason given"] + underlying + state).joined(separator: ", ")
  }
}

@MainActor
private final class PasskeyAuthorization: NSObject, ASAuthorizationControllerDelegate,
  ASAuthorizationControllerPresentationContextProviding
{
  private let controller: ASAuthorizationController
  private let window: UIWindow
  private var ended: CheckedContinuation<Void, Never>?
  private(set) var result = Result<any ASAuthorizationCredential, any Error>.failure(
    ASAuthorizationError(.canceled))

  init(_ request: ASAuthorizationRequest, over window: UIWindow) {
    controller = ASAuthorizationController(authorizationRequests: [request])
    self.window = window
    super.init()
    controller.delegate = self
    controller.presentationContextProvider = self
  }

  func perform(_ options: ASAuthorizationController.RequestOptions) async {
    guard !Task.isCancelled else {
      return
    }

    await withCheckedContinuation { continuation in
      ended = continuation
      controller.performRequests(options: options)
    }
  }

  func cancel() {
    controller.cancel()
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    window
  }

  func authorizationController(
    controller: ASAuthorizationController,
    didCompleteWithAuthorization authorization: ASAuthorization
  ) {
    end(.success(authorization.credential))
  }

  func authorizationController(
    controller: ASAuthorizationController, didCompleteWithError error: any Error
  ) {
    end(.failure(error))
  }

  private func end(_ result: Result<any ASAuthorizationCredential, any Error>) {
    self.result = result
    ended?.resume()
    ended = nil
  }
}

private struct SigningOptions: Decodable {
  let allowCredentials: [Credential]?
  let challenge: Base64URL
  let rpId: String
}

private struct CreationOptions: Decodable {
  struct RelyingParty: Decodable {
    let id: String
  }

  struct User: Decodable {
    let displayName: String?
    let id: Base64URL
    let name: String
  }

  let challenge: Base64URL
  let excludeCredentials: [Credential]?
  let rp: RelyingParty
  let user: User
}

private struct Credential: Decodable {
  let id: Base64URL

  var descriptor: ASAuthorizationPlatformPublicKeyCredentialDescriptor {
    ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: id.data)
  }
}

private struct PasskeyResponse: Encodable {
  struct Extensions: Encodable {}

  struct Response: Encodable {
    var attestationObject: Base64URL?
    var authenticatorData: Base64URL?
    let clientDataJSON: Base64URL
    var signature: Base64URL?
    var transports: [String]?
    var userHandle: Base64URL?
  }

  let authenticatorAttachment: String
  let clientExtensionResults = Extensions()
  let id: Base64URL
  let rawId: Base64URL
  let response: Response
  let type = "public-key"

  init(id: Base64URL, attachment: ASAuthorizationPublicKeyCredentialAttachment, response: Response)
  {
    authenticatorAttachment = attachment == .crossPlatform ? "cross-platform" : "platform"
    self.id = id
    rawId = id
    self.response = response
  }
}

private struct Base64URL: Codable {
  let data: Data

  init(data: Data) {
    self.data = data
  }

  init?(_ text: String) {
    let base64 = text.replacing("-", with: "+").replacing("_", with: "/")
    let padding = String(repeating: "=", count: (4 - base64.count % 4) % 4)

    guard let data = Data(base64Encoded: base64 + padding) else {
      return nil
    }

    self.data = data
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.singleValueContainer()

    guard let value = Self(try container.decode(String.self)) else {
      throw DecodingError.dataCorruptedError(in: container, debugDescription: "Not base64url")
    }

    self = value
  }

  func encode(to encoder: any Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(
      data.base64EncodedString()
        .replacing("+", with: "-")
        .replacing("/", with: "_")
        .replacing("=", with: ""))
  }
}
