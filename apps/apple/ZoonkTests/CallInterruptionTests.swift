import AVFoundation
import Testing

@testable import Zoonk

/// A phone call answered from its banner only takes the audio: the app never leaves the screen.
@MainActor @Test(.timeLimit(.minutes(1)))
func aPhoneCallThatTakesTheAudioInterruptsATestsCall() async {
  var interruptions = SharedAudioSession.interruptions().makeAsyncIterator()
  NotificationCenter.default.post(
    name: AVAudioSession.interruptionNotification, object: AVAudioSession.sharedInstance(),
    userInfo: [
      AVAudioSessionInterruptionTypeKey: AVAudioSession.InterruptionType.began.rawValue
    ])
  let interruption: Void? = await interruptions.next()
  #expect(interruption != nil)
}
