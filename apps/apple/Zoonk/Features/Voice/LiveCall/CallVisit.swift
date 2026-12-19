import AVFoundation
import Observation
import SwiftUI

struct CallIntent {
  let intro: CallIntro
  let typing: Bool

  func matches(_ conversation: LanguageConversation) -> Bool {
    let current = CallIntro(conversation)
    return !conversation.locked && current.title == intro.title
      && current.character == intro.character
      && current.situation == intro.situation && current.targetLanguage == intro.targetLanguage
      && current.level == intro.level && current.callsCharacter == intro.callsCharacter
      && current.speakingTask == intro.speakingTask && current.minutes == intro.minutes
  }
}

@MainActor
@Observable
final class CallVisit {
  enum Outcome {
    case prepared(CallSource)
    case started(String, CallIntent)
    case refused(CallReservation)
    case microphone
    case changed
  }

  let request = VisitRequest<Outcome>()
  private(set) var writing = false
  private var draft: (id: String, text: String)?
  private var phase = ScenePhase.active
  private var foreground: CheckedContinuation<Void, Never>?

  var micBlocked: Bool {
    if case .microphone = request.outcome { return true }
    return false
  }

  var refusal: CallReservation? {
    if case .refused(let value) = request.outcome { return value }
    return nil
  }

  func prepare(
    _ source: CallSource, situation: String, voice: VoiceServices,
    onReady: @escaping (CallSource) -> Void
  ) {
    guard !request.isRunning, phase == .active else { return }
    var input = source.preparation
    var prepared = source
    if case .personal(let goalId, nil) = source {
      let text = situation.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !text.isEmpty, text.utf16.count <= 240 else { return }
      let id = if let draft, draft.text == text { draft.id } else { UUID().uuidString.lowercased() }
      draft = (id, text)
      input.scenarioId = id
      input.situation = text
      prepared = .personal(goalId: goalId, scenarioId: id)
    }
    writing = true
    request.run {
      defer {
        if let goalId = input.goalId { voice.unitCalls(goalId: goalId).invalidate() }
      }
      let result = await voice.cache.mutate { session in
        try await voice.liveCalls.prepare(input, token: session.bearerToken)
      }
      switch result {
      case .done(.done):
        return .prepared(prepared)
      case .done(.refused(let refusal)): return .refused(CallReservation(refusal: refusal))
      case .failed(.notFound): return .changed
      case .failed: return .refused(.failed)
      case .obsolete: return nil
      }
    } then: { outcome in
      switch outcome {
      case .prepared(let prepared): onReady(prepared)
      case .changed: onReady(source)
      default: break
      }
    }
  }

  func call(
    _ input: Components.Schemas.LanguageConversationStartInput,
    intent: CallIntent, voice: VoiceServices,
    microphone: @escaping @MainActor () async -> Bool = {
      await AVAudioApplication.requestRecordPermission()
    },
    onReady: @escaping (String?, CallIntent) -> Void
  ) {
    guard !request.isRunning, phase == .active else { return }
    writing = false
    let owner = voice.cache.session.authenticatedSession
    request.run {
      if !intent.typing {
        let granted = await microphone()
        guard !Task.isCancelled else { return nil }
        if self.phase == .inactive {
          await withCheckedContinuation { self.foreground = $0 }
        }
        guard granted else { return .microphone }
      }
      return await self.start(input, intent: intent, voice: voice, owner: owner)
    } then: { outcome in
      switch outcome {
      case .started(let id, let intent): onReady(id, intent)
      case .changed: onReady(nil, intent)
      default: break
      }
    }
  }

  private func start(
    _ input: Components.Schemas.LanguageConversationStartInput, intent: CallIntent,
    voice: VoiceServices, owner: AuthenticatedSession?
  ) async -> Outcome? {
    guard !Task.isCancelled, phase == .active, owner == voice.cache.session.authenticatedSession
    else { return nil }
    let result = await voice.cache.mutate { session in
      try await voice.liveCalls.start(input, token: session.bearerToken)
    }
    guard phase == .active else { return nil }
    switch result {
    case .done(.done(.done(let id))): return .started(id, intent)
    case .done(.done(.refused(let refusal))):
      if refusal.code == "BLOCK_FINISHED" { return .changed }
      return .refused(CallReservation(refusal: refusal))
    case .done(.writing), .failed(.notFound): return .changed
    case .failed: return .refused(.failed)
    case .obsolete: return nil
    }
  }

  func scene(_ phase: ScenePhase) {
    self.phase = phase
    if phase == .background { leave() }
    if phase == .active {
      foreground?.resume()
      foreground = nil
      if micBlocked, AVAudioApplication.shared.recordPermission == .granted {
        request.outcome = nil
      }
    }
  }

  func leave() {
    request.leave()
    foreground?.resume()
    foreground = nil
  }
}
