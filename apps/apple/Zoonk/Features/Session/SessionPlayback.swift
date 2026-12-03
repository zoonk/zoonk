import Observation

struct CompletedStudyBlock: Hashable, Sendable {
  let sessionID: String
  let blockID: String
}

/// What one window's session shows: the question block playing, the moment the last one ended with,
/// or the summary after "Stop for today". Each window's router keeps its own, so another window's
/// block never replaces the answer in progress here.
@MainActor
@Observable
final class SessionPlayback {
  struct LessonStory {
    let beats: [StoryBeat]
    let soundsEnabled: Bool
  }

  private(set) var playingBlockID: String?
  /// The step a tap on another screen opened the session on, which waits there for the learner's
  /// Start; nil for the day's next step.
  private(set) var shownBlockID: String?
  private(set) var moment: BlockMoment?
  private(set) var readback: CompletedStudyBlock?
  /// The story a lesson told about `moment` as it saved, which the session tells in its place.
  private(set) var lessonStory: LessonStory?
  private(set) var stoppedSessionID: String?

  func nextBlock(in day: StudyDay) -> StudyBlock? {
    day.blocks.first { $0.id != nil && $0.id == shownBlockID && !$0.isFinished }
      ?? day.nextBlock
  }

  func play(blockID: String) {
    leave()
    playingBlockID = blockID
  }

  func show(blockID: String?) {
    leave()
    shownBlockID = blockID
  }

  func show(readback: CompletedStudyBlock) {
    leave()
    self.readback = readback
  }

  func finish(_ completion: BlockMoment?) {
    playingBlockID = nil
    readback = nil
    moment = completion
    lessonStory = nil
  }

  /// A day's lesson just saved: the session tells its story and ends it on Up next.
  func finish(lesson completion: BlockMoment, beats: [StoryBeat], soundsEnabled: Bool) {
    leave()
    moment = completion
    lessonStory = LessonStory(beats: beats, soundsEnabled: soundsEnabled)
  }

  /// The story's last Continue: the session shows the day as it now stands.
  func closeStory() {
    moment = nil
    readback = nil
    lessonStory = nil
  }

  /// Stopping from Up next ends its story too, so going on shows the day, not the story again.
  func stop(sessionID: String) {
    leave()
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
    closeStory()
    stoppedSessionID = nil
  }
}
