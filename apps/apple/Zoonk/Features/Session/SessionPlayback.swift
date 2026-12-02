import Observation

/// What one window's session shows: the question block playing, the moment the last one ended with,
/// or the summary after "Stop for today". Each window's router keeps its own, so another window's
/// block never replaces the answer in progress here.
@MainActor
@Observable
final class SessionPlayback {
  private(set) var playingBlockID: String?
  /// The step a tap on another screen opened the session on, which waits there for the learner's
  /// Start; nil for the day's next step.
  private(set) var shownBlockID: String?
  private(set) var moment: BlockMoment?
  /// The story a lesson told about `moment` as it saved, which the session tells in its place.
  private(set) var lessonBeats: [StoryBeat]?
  private(set) var stoppedSessionID: String?

  func nextBlock(in day: StudyDay) -> StudyBlock? {
    day.blocks.first { $0.id != nil && $0.id == shownBlockID && !$0.isFinished }
      ?? day.nextBlock
  }

  func play(blockID: String) {
    playingBlockID = blockID
    shownBlockID = nil
    moment = nil
    lessonBeats = nil
    stoppedSessionID = nil
  }

  func show(blockID: String?) {
    playingBlockID = nil
    shownBlockID = blockID
    moment = nil
    lessonBeats = nil
    stoppedSessionID = nil
  }

  func finish(_ completion: BlockMoment?) {
    playingBlockID = nil
    moment = completion
    lessonBeats = nil
  }

  /// A day's lesson just saved: the session tells its story and ends it on Up next.
  func finish(lesson completion: BlockMoment, beats: [StoryBeat]) {
    playingBlockID = nil
    shownBlockID = nil
    stoppedSessionID = nil
    moment = completion
    lessonBeats = beats
  }

  /// The story's last Continue: the session shows the day as it now stands.
  func closeStory() {
    moment = nil
    lessonBeats = nil
  }

  /// Stopping from Up next ends its story too, so going on shows the day, not the story again.
  func stop(sessionID: String) {
    playingBlockID = nil
    shownBlockID = nil
    moment = nil
    lessonBeats = nil
    stoppedSessionID = sessionID
  }

  /// "Keep going" after "Stop for today": the next stop shows again.
  func resume(sessionID: String) {
    if stoppedSessionID == sessionID {
      stoppedSessionID = nil
    }
  }

  func leave() {
    playingBlockID = nil
    shownBlockID = nil
    moment = nil
    lessonBeats = nil
    stoppedSessionID = nil
  }
}
