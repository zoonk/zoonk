import SwiftUI

extension LessonAudio {
  static func speech(_ player: SpeechPlayer) -> LessonAudio {
    LessonAudio(
      play: { url, rate, autoplay, owner in
        await player.play(.recording(url), rate: rate, owner: owner, autoplay: autoplay)
        if case .failed = player.state(for: owner) { return .failed }
        return .ended
      },
      speak: { text, language, recording, rate, autoplay, owner in
        await player.play(
          .word(text, recording: recording, language: language), rate: rate, owner: owner,
          fallback: recording == nil ? nil : (text, language), autoplay: autoplay)
      },
      playTake: { data, milliseconds, owner in
        try await player.playTake(data, milliseconds: milliseconds, owner: owner)
      },
      stop: { owner in player.stop(owner: owner) },
      state: { owner in player.state(for: owner) })
  }
}
