import Foundation
import Observation

/// One written task while its screen is open: the question, the answer being written, its grades.
/// The text stays on this device as it's typed and goes to the block's saved draft a moment later,
/// so "Continue" works on another device. Nothing the learner wrote is ever overwritten without
/// their say: a draft saved on another device meanwhile stops the saving until they pick one.
@MainActor
@Observable
final class EssayWriter {
  enum Mode: Equatable {
    case question
    case write
    case result
    /// A rewrite past the day's extra grades: the task waits for tomorrow.
    case refused
  }

  enum Status: Equatable {
    case idle
    case grading
    case failed
  }

  /// The longest answer the server saves or grades, in UTF-16 code units (core's
  /// `MAX_ESSAY_CHARACTERS`).
  nonisolated static let maxLength = 48_000
  /// The longest writing time the server takes (core's `MAX_WRITING_MS`).
  static let maxWritingTime = Duration.seconds(24 * 60 * 60)

  private static let saveAfter = Duration.seconds(1.5)
  private static let slowAfter = Duration.seconds(20)
  private static let timeout = Duration.seconds(120)

  let essay: Resource<EssayView>
  var mode: Mode
  private(set) var status = Status.idle
  private(set) var failures = 0
  private(set) var slow = false
  private(set) var isRewriting = false
  private(set) var needsAccount = false
  /// The block's saved grades, newest first.
  private(set) var answers: [WritingAnswer]
  private(set) var text: String
  /// A draft saved on another device over the one `text` was typed on: nothing saves until the
  /// learner keeps theirs or takes this one.
  private(set) var conflict: WritingDraft?
  /// The last save didn't get through; the text is kept on this device and goes again.
  private(set) var saveFailed = false
  /// What was typed after an answer of the block went for grading the first time: a lost answer's
  /// grade comes back for that first text, so these edits wait for the block's next rewrite.
  private(set) var editsAfterGrading: KeptWriting.Edits?

  @ObservationIgnored private var admissionId: String?
  @ObservationIgnored private var revision: Int
  /// Nil when nothing is saved yet, so a rewrite emptied at once is still saved as a draft.
  @ObservationIgnored private var savedText: String?
  @ObservationIgnored private var admissionGraded = false
  @ObservationIgnored private var keptByEditor: KeptWriting.Kept?
  /// A save sent over `revision` without an answer yet: it may have landed.
  @ObservationIgnored private var sending: String?
  @ObservationIgnored private var saveRetries = 0
  @ObservationIgnored private var writingTime = Duration.zero
  @ObservationIgnored private var writingSince: ContinuousClock.Instant?
  @ObservationIgnored private var saveTask: Task<Void, Never>?
  @ObservationIgnored private var saving: Task<Bool, Never>?
  @ObservationIgnored private let store: ExamStore
  @ObservationIgnored private let blockId: String
  @ObservationIgnored private let defaults: UserDefaults

  init(
    store: ExamStore, view: EssayView, admissionId: String?, defaults: UserDefaults = .standard
  ) {
    self.store = store
    self.defaults = defaults
    blockId = view.blockId
    essay = store.essay(blockId: view.blockId)
    answers = view.drafts
    let admissionId = view.admissionId ?? view.draft?.admissionId ?? admissionId
    self.admissionId = admissionId
    revision = view.draft?.revision ?? 0
    savedText = view.draft?.text ?? ""
    var text = view.draft?.text ?? ""

    let kept = KeptWriting.read(view.blockId, in: defaults)
    switch KeptWriting.recover(
      kept, saved: view.draft, admissionId: admissionId,
      latest: view.drafts.first.map { ($0.attemptId, $0.text) })
    {
    case .saved:
      break
    case .kept(let kept):
      text = kept
    case .conflict(let kept):
      text = kept
      conflict = view.draft
    case .afterGrading(let kept):
      editsAfterGrading = kept
    }

    // The record as stored, so replacing it later finds it unchanged.
    keptByEditor = KeptWriting.offered(kept, admissionId: admissionId) == nil ? nil : kept
    self.text = text
    // A cleared draft is still an answer being written.
    mode = view.draft != nil || view.drafts.isEmpty ? .question : .result
  }

  var latest: WritingAnswer? { answers.first }

  var hasDraft: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

  var canSend: Bool { hasDraft && status != .grading && conflict == nil }

  private var isEditing: Bool { !admissionGraded && (mode == .question || mode == .write) }

  /// What this device typed and the server doesn't have yet goes as soon as the screen opens,
  /// without another keystroke.
  func resumeSaving() {
    if isEditing, text != savedText { scheduleSave(after: .zero) }
  }

  func write(_ next: String) {
    // What's being graded is what was sent: nothing typed meanwhile would be read.
    guard status != .grading else { return }

    text = next
    keep(typed: true)
    scheduleSave(after: Self.saveAfter)
  }

  /// Writing time is the time the editor is in use: a day away, the app in the background or a
  /// changed clock adds nothing to it.
  func startTiming() {
    writingSince = writingSince ?? .now
  }

  func stopTiming() {
    guard let writingSince else { return }
    writingTime += writingSince.duration(to: .now)
    self.writingSince = nil
  }

  private var writingMs: Int {
    let time = min(
      writingTime + (writingSince.map { $0.duration(to: .now) } ?? .zero), Self.maxWritingTime)
    return Int(time / .milliseconds(1))
  }

  /// Saves what's typed now, after any save still out. False when the server doesn't have it yet.
  @discardableResult
  func flush() async -> Bool {
    saveTask?.cancel()
    let previous = saving
    let next = Task { [weak self] () -> Bool in
      _ = await previous?.value
      return await self?.save() ?? false
    }
    saving = next
    return await next.value
  }

  /// "Keep this one": what's typed here goes over the other device's draft. At revision 0 the other
  /// version was never saved (a rewrite offering edits kept here), so whichever is picked saves next.
  func keepThisOne() async {
    guard let other = conflict else { return }
    if other.revision > 0 { acknowledge(other) }
    conflict = nil
    await flush()
  }

  /// "Use the other": the other device's draft replaces what's typed here.
  func useTheOther() {
    guard let other = conflict else { return }
    conflict = nil

    guard other.revision > 0 else {
      write(other.text)
      return
    }

    text = other.text
    acknowledge(other)
  }

  private func scheduleSave(after delay: Duration) {
    saveTask?.cancel()
    saveTask = Task { [weak self] in
      try? await Task.sleep(for: delay)
      guard !Task.isCancelled else { return }
      await self?.flush()
    }
  }

  private func save() async -> Bool {
    guard isEditing else { return true }
    guard conflict == nil else { return false }

    let current = text
    guard current != savedText else {
      saveFailed = false
      return true
    }

    guard let admissionId = await admission() else {
      failSave()
      return false
    }

    let earlier = sending
    sending = current
    keep()

    let draft = WritingDraft(admissionId: admissionId, revision: revision, text: current)

    let result = await store.saveWritingDraft(blockId: blockId, draft: draft)
    guard isEditing, self.admissionId == admissionId else { return true }

    switch result {
    case .done(.saved(let saved)):
      acknowledge(saved)
      return true
    // This device's own earlier save landed though its answer was lost: build on it.
    case .done(.conflict(let newer))
    where newer.revision == revision + 1 && [earlier, current].contains(newer.text):
      acknowledge(newer)
      return await save()
    case .done(.conflict(let newer)):
      sending = nil
      conflict = newer
      keep()
      return false
    case .done(.closed):
      // The answer was sent already, from another device or by a grading whose answer was lost.
      essay.invalidate()
      await essay.refresh()
      return false
    case .failed:
      failSave()
      return false
    case .obsolete:
      return false
    }
  }

  /// The server holds `saved`: what's typed since stays on this device and goes next.
  private func acknowledge(_ saved: WritingDraft) {
    revision = saved.revision
    savedText = saved.text
    // Opening the block again on this device starts from this draft, not the one read first.
    essay.update { view in
      var view = view
      view.admissionId = saved.admissionId
      view.draft = saved
      return view
    }
    sending = nil
    saveFailed = false
    saveRetries = 0

    if text == saved.text {
      replaceKept(nil)
    } else {
      keep()
    }
  }

  /// Offline, the text goes again a little later, without another keystroke.
  private func failSave() {
    saveFailed = true
    saveRetries += 1
    scheduleSave(after: .seconds(min(1 << min(saveRetries, 4), 15)))
  }

  private func keep(typed: Bool = false) {
    let next = KeptWriting.Kept(
      admissionId: admissionId, base: revision, text: text, sending: sending, version: UUID())
    if typed {
      KeptWriting.keep(next, blockId: blockId, in: defaults)
      keptByEditor = next
    } else {
      replaceKept(next)
    }
  }

  private func replaceKept(_ next: KeptWriting.Kept?) {
    guard KeptWriting.read(blockId, in: defaults) == keptByEditor else { return }
    if let next {
      KeptWriting.keep(next, blockId: blockId, in: defaults)
    } else {
      KeptWriting.clear(blockId, in: defaults)
    }
    keptByEditor = next
  }

  /// The admission its start issued; a block opened without one replays its start.
  private func admission() async -> String? {
    if let admissionId { return admissionId }

    guard case .done(.ready(let id)) = await store.startWriting(blockId: blockId) else {
      return nil
    }

    admissionId = id
    return id
  }

  /// Sending the same admission again replays its grade, so a send that failed can go again.
  func send() async {
    guard status != .grading, conflict == nil else { return }

    let text = text
    status = .grading
    slow = false

    let slowTask = Task {
      try? await Task.sleep(for: Self.slowAfter)
      if !Task.isCancelled { slow = true }
    }
    defer { slowTask.cancel() }

    guard let admissionId = await admission() else {
      fail()
      return
    }

    await flush()

    // Another device's draft turned up: the learner picks before anything is graded.
    guard conflict == nil else {
      status = .idle
      return
    }

    let blockId = blockId
    let durationMs = writingMs
    let result: MutationResult<EssaySubmission>? = await within(Self.timeout) { [store] in
      await store.write(invalidating: [.learnerModel, .userProgress, .userSession]) { api, token in
        try await api.submitEssay(
          token: token, blockId: blockId, admissionId: admissionId, text: text,
          durationMs: durationMs)
      }
    }

    switch result {
    case .done(.graded(let answer)):
      admissionGraded = true
      // The answer shown is the one this admission saved, by its attempt, even when another device
      // has a newer one; a rewrite finds that newer one when it starts.
      answers = [answer] + answers.filter { $0.attemptId != answer.attemptId }

      if answer.text != text {
        editsAfterGrading = .init(text: text, over: answer.attemptId)
        replaceKept(
          .init(
            admissionId: admissionId, base: revision, text: text, graded: answer.attemptId,
            version: UUID()))
      } else {
        replaceKept(nil)
      }

      essay.invalidate()
      await essay.refresh()
      status = .idle
      failures = 0
      writingTime = .zero
      writingSince = nil
      mode = .result
    case .done(.blockNotActive):
      fail()
      // The block was finished or skipped elsewhere; a fresh read shows it closed.
      essay.invalidate()
      await essay.refresh()
    case .obsolete:
      status = .idle
    case .failed, nil:
      fail()
    }
  }

  private func fail() {
    failures += 1
    status = .failed
  }

  /// A tap on "Rewrite" is a start, admitted here; past the day's extra grades it's refused before
  /// a word is written. It starts from what was typed after grading, when there is any; over an
  /// answer other than this one, the learner picks which of the two to rewrite. When another device
  /// rewrote this answer and had it graded since, nothing starts: that newer answer shows instead.
  func rewrite() async {
    guard !isRewriting else { return }

    isRewriting = true
    defer { isRewriting = false }

    guard let latest, !latest.attemptId.isEmpty else {
      failures += 1
      return
    }

    switch await store.startWriting(blockId: blockId, previousAttemptId: latest.attemptId) {
    case .done(.unavailable):
      essay.invalidate()
      await essay.refresh()

      guard let newer = essay.freshValue?.drafts.first, newer.attemptId != latest.attemptId else {
        failures += 1
        return
      }

      answers = [newer] + answers.filter { $0.attemptId != newer.attemptId }

      // The newer answer already holds the edits kept here: there's nothing left to rewrite from.
      if editsAfterGrading?.text == newer.text {
        editsAfterGrading = nil
        replaceKept(nil)
      }
    case .done(.ready(let id)):
      admissionId = id
      admissionGraded = false
      revision = 0
      savedText = nil
      sending = nil
      conflict = nil
      writingTime = .zero
      writingSince = nil
      let edits = editsAfterGrading
      editsAfterGrading = nil

      // Edits of an earlier answer: the learner picks which to rewrite, and until then the device
      // keeps the edits as they were, so opening the block again asks again.
      if let edits, edits.over != latest.attemptId {
        text = edits.text
        conflict = WritingDraft(admissionId: id, revision: 0, text: latest.text)
      } else {
        write(edits?.text ?? latest.text)
      }

      mode = .write
    case .done(.limitReached):
      mode = .refused
    case .done(.signUpRequired):
      failures = 0
      needsAccount = true
    case .done, .failed, .obsolete:
      failures += 1
    }
  }
}

/// What this device typed and the server may not have, with the admission it was typed under and
/// the saved draft's revision it was typed over. A record is an edit: an empty text is a cleared
/// answer, and no record is no edit.
enum KeptWriting {
  struct Kept: Codable, Equatable {
    var admissionId: String?
    var base: Int
    var text: String
    /// A save sent over `base` without an answer: it may have landed.
    var sending: String?
    /// The answer these are edits of, typed after it was graded: for the block's next rewrite.
    var graded: String?
    var version: UUID?
  }

  /// Edits kept for the block's next rewrite, typed over the answer `over`, which another device may
  /// have rewritten since.
  struct Edits: Equatable {
    var text: String
    var over: String
  }

  enum Recovery: Equatable {
    /// No edit of this device's to keep: the saved draft.
    case saved
    /// This device's edit, typed over the draft the server has (or over its own save that landed).
    case kept(String)
    /// This device's edit and a different draft saved elsewhere since: the learner picks.
    case conflict(String)
    /// Edits typed after the answer was graded: the rewrite starts from them.
    case afterGrading(Edits)
  }

  static func edits(after answer: WritingAttempt, in defaults: UserDefaults = .standard) -> Edits? {
    guard
      case .afterGrading(let edits) = recover(
        answer.blockId.flatMap { read($0, in: defaults) }, saved: nil,
        admissionId: answer.admissionId, latest: (answer.attemptId, answer.text))
    else { return nil }

    return edits
  }

  private static func key(_ blockId: String) -> String { "writing.\(blockId)" }

  static func read(_ blockId: String, in defaults: UserDefaults) -> Kept? {
    defaults.data(forKey: key(blockId)).flatMap {
      try? JSONDecoder().decode(Kept.self, from: $0)
    }
  }

  static func keep(_ kept: Kept, blockId: String, in defaults: UserDefaults) {
    defaults.set(try? JSONEncoder().encode(kept), forKey: key(blockId))
  }

  static func clear(_ blockId: String, in defaults: UserDefaults) {
    defaults.removeObject(forKey: key(blockId))
  }

  /// This device's copy for the admission written under now: typed under it, or edits kept after
  /// one of the block's answers was graded, which nothing saved under it has seen yet. Never a copy
  /// typed under another admission (a rewrite since, or another device's start).
  static func offered(_ kept: Kept?, admissionId: String?) -> Kept? {
    guard let kept else { return nil }
    if kept.admissionId == admissionId || admissionId == nil { return kept }
    guard kept.graded != nil else { return nil }

    var offered = kept
    offered.admissionId = admissionId
    offered.base = 0
    offered.sending = nil
    return offered
  }

  /// Within its admission, the edit wins over the revision it was typed on; a newer one saved
  /// elsewhere is the learner's call. `latest` is the block's newest graded answer, for a block with
  /// no draft left.
  static func recover(
    _ kept: Kept?, saved: WritingDraft?, admissionId: String?,
    latest: (attemptId: String, text: String)?
  ) -> Recovery {
    guard let kept = offered(kept, admissionId: admissionId) else { return .saved }

    // An answer was graded since: what differs from the newest one waits for the rewrite.
    if saved == nil, let latest {
      let isBlank = kept.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      return !isBlank && kept.text != latest.text
        ? .afterGrading(.init(text: kept.text, over: kept.graded ?? latest.attemptId)) : .saved
    }

    guard let saved, saved.revision > kept.base else { return .kept(kept.text) }

    if saved.text == kept.text { return .saved }

    // Its own save landed and the answer was lost: what's typed since builds on it.
    if saved.revision == kept.base + 1, saved.text == kept.sending { return .kept(kept.text) }

    return .conflict(kept.text)
  }
}
