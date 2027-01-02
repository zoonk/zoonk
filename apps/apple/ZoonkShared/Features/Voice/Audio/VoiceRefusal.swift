import Foundation
import OpenAPIRuntime

struct VoiceRefusal: Error, Equatable, Sendable {
  let status: Int
  let code: String
  let details: OpenAPIValueContainer?
  /// When this device received it, which its instant is read against.
  var receivedAt = Date.now

  var isNoSpeech: Bool {
    code == "NO_SPEECH"
  }

  var isMissedStart: Bool {
    code == "MISSED_START"
  }

  var isPlusRequired: Bool {
    code == "PLUS_REQUIRED"
  }

  var resource: String? {
    let object = details?.value as? [String: (any Sendable)?]
    let limit = (object?["limit"] ?? nil) as? [String: (any Sendable)?]
    return (limit?["resource"] ?? nil) as? String
  }

  /// Mirrors main's `readRefusedLimit`: 403 asks a guest to sign up, 402 a free learner to wait or
  /// subscribe, a 429 is a short break or a subscriber's cap for today.
  var limit: HelpLimit? {
    guard [402, 403, 429].contains(status), !isPlusRequired else {
      return nil
    }

    if code == "SIGN_UP_REQUIRED" {
      return .signUpRequired
    }

    let object = details?.value as? [String: (any Sendable)?]

    if code == "SLOW_DOWN" {
      let value = object?["retryAfterSeconds"] ?? nil
      let seconds = (value as? Int) ?? (value as? Double).map(Int.init) ?? 60
      return .slowDown(until: receivedAt.addingTimeInterval(TimeInterval(seconds)))
    }

    let limit = (object?["limit"] ?? nil) as? [String: (any Sendable)?] ?? object

    let tier =
      ((limit?["tier"] ?? nil) as? String).flatMap(LearnerTier.init)
      ?? (status == 403 ? .guest : status == 402 ? .free : .plus)

    return .reached(
      period: (limit?["period"] ?? nil) as? String, tier: tier,
      availableAt: Date(
        opening: (limit?["availableAt"] ?? object?["availableAt"] ?? nil) as? String,
        receivedAt: receivedAt))
  }
}

extension Date {
  /// An instant the server sends as ISO 8601 text, with or without fractions of a second.
  init?(serverInstant text: String) {
    guard
      let date = (try? Date(text, strategy: .iso8601))
        ?? (try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
    else {
      return nil
    }

    self = date
  }

  /// Main's `useOpeningDay` with `receivedAt`: a refusal's instant as this device received it. One
  /// already past by then came from a server whose clock is behind this device's, so its day can't
  /// be told here: there is none, and the refusal stands until the next try.
  init?(opening text: String?, receivedAt: Date) {
    guard let text, let date = Date(serverInstant: text), date > receivedAt else {
      return nil
    }

    self = date
  }
}

func voiceRefusal(status: Int, error: Components.Schemas._Error?) -> VoiceRefusal {
  VoiceRefusal(
    status: status,
    code: error?.error.code ?? "",
    details: error?.error.details)
}

/// Transport failures stay errors, which `AppCache.mutate` reads.
enum Refusable<Value: Sendable>: Sendable {
  case done(Value)
  case refused(VoiceRefusal)
}

enum GradeOutcome<Value: Sendable>: Sendable {
  case graded(Value)
  case noSpeech
  /// A likely clipped opening; the answer was not graded.
  case missedStart
  case limit(HelpLimit)
  case failed
  case obsolete
}
