import SwiftUI

/// "I said it right" on a wrong spoken verdict. It names the take the grade can dispute, keeps the
/// take's audio until its bar goes, claims the dispute once, and sends the recording only when the
/// learner says so. When the server takes the miss back (`disputed`), `onDisputed` takes it back on
/// the screen too; when the take already counted (`counted`), the verdict stays and only the action
/// goes; when the request fails, the action comes back. Either way the bar's note says why.
@MainActor
@Observable
final class SpokenTakeDispute {
  enum Status: Equatable {
    case open
    case disputing
    case disputed
    case counted
  }

  /// Why the last "I said it right" didn't take the miss back, until the verdict goes.
  enum Notice: Equatable {
    case failed
    case counted
  }

  /// The bar's ask to send this take's recording.
  enum Recording: Equatable {
    case asked
    case sending
    case sent
    case failed
  }

  struct Answer: Equatable, Sendable {
    let isDisputed: Bool
    let wantsRecording: Bool
  }

  struct Requests {
    let dispute: @MainActor (_ takeId: String) async -> MutationResult<Answer>
    /// True once the recording is kept; false when the server didn't want it after all.
    let send: @MainActor (_ takeId: String, _ audio: Data) async -> MutationResult<Bool>
  }

  var localTake: Data? { status == .open ? audio : nil }

  let takeId: String
  private(set) var status = Status.open
  /// Nil when there's nothing to ask: the server doesn't want the recording, or the audio is gone.
  private(set) var recording: Recording?
  private(set) var notice: Notice?
  /// Runs once, when the server took the miss back.
  @ObservationIgnored var onDisputed: (@MainActor () -> Void)?
  @ObservationIgnored private(set) var audio: Data?
  @ObservationIgnored private var claim: Task<Void, Never>?
  @ObservationIgnored private var isReleased = false
  @ObservationIgnored private var movesFocus = false
  @ObservationIgnored private let requests: Requests

  init(takeId: String, audio: Data?, requests: Requests) {
    self.takeId = takeId
    self.audio = audio
    self.requests = requests
  }

  /// "I said it right" shows while the bar it was graded in does.
  var showsAction: Bool {
    status == .disputing || (status == .open && !isReleased)
  }

  func dispute() {
    guard status == .open, !isReleased else {
      return
    }

    status = .disputing
    notice = nil
    claim = Task { await claimDispute() }
  }

  func settled() async {
    await claim?.value
  }

  func sendRecording() {
    guard recording == .asked || recording == .failed, let audio else {
      return
    }

    recording = .sending

    Task {
      switch await requests.send(takeId, audio) {
      case .done(let isKept):
        self.audio = nil
        recording = isKept ? .sent : nil
      case .failed, .obsolete:
        recording = self.audio == nil ? nil : .failed
      }
    }
  }

  /// The bar went (Continue, the next take): the audio goes with it, and so does an open action.
  /// A recording already on its way still arrives.
  func release() {
    isReleased = true
    audio = nil
    notice = nil

    if recording == .asked || recording == .failed {
      recording = nil
    }
  }

  /// True once, right after the server took the miss back, so focus moves to the new verdict.
  func takesFocus() -> Bool {
    defer { movesFocus = false }
    return movesFocus
  }

  private func claimDispute() async {
    switch await requests.dispute(takeId) {
    case .done(let answer) where answer.isDisputed:
      if !answer.wantsRecording {
        audio = nil
      }

      recording = audio == nil ? nil : .asked
      movesFocus = true
      status = .disputed
      onDisputed?()
    case .done:
      audio = nil
      notice = isReleased ? nil : .counted
      status = .counted
    case .failed:
      // A bar already gone has no note to show, and its action is no longer there to try again.
      notice = isReleased ? nil : .failed
      status = .open
    case .obsolete:
      status = .open
    }
  }
}

extension Collection where Element == SpokenTakeDispute {
  /// An answer or a finish can make the server count a held take.
  @MainActor
  func settlePendingDisputes() async {
    for dispute in self where dispute.status == .disputing {
      await dispute.settled()
    }
  }
}

extension VoiceServices {
  /// The dispute changes what the grade would have written; the recording changes nothing a
  /// screen shows.
  var spokenTakeRequests: SpokenTakeDispute.Requests {
    SpokenTakeDispute.Requests(
      dispute: { [api, cache] takeId in
        await cache.mutate(
          invalidating: [.learnerModel, .userProgress, .userSession], wrote: \.isDisputed
        ) { identity in
          try await api.disputeSpokenTake(takeId: takeId, token: identity.bearerToken)
        }
      },
      send: { [api, cache] takeId, audio in
        await cache.mutate { identity in
          try await api.shareSpokenTakeRecording(
            takeId: takeId, audio: audio, token: identity.bearerToken)
        }
      })
  }

  func spokenTakeDispute(id: String?, audio: Data) -> SpokenTakeDispute? {
    id.map { SpokenTakeDispute(takeId: $0, audio: audio, requests: spokenTakeRequests) }
  }
}

/// One take's dispute is itself, wherever it's passed.
extension SpokenTakeDispute: Hashable {
  nonisolated static func == (lhs: SpokenTakeDispute, rhs: SpokenTakeDispute) -> Bool {
    lhs === rhs
  }

  nonisolated func hash(into hasher: inout Hasher) {
    hasher.combine(ObjectIdentifier(self))
  }
}

extension SpokenTakeDispute {
  nonisolated static let notCounted = LocalizedStringResource(
    "Not counted", table: "Voice",
    comment:
      "Verdict word on a spoken answer the learner said was right: this answer doesn't count toward their score."
  )

  var isDisputed: Bool { status == .disputed }

  /// The bar's note while the last "I said it right" didn't take the miss back.
  var barNote: BarNote? {
    switch notice {
    case .failed:
      BarNote(
        LocalizedStringResource(
          "We couldn't take this answer back. Wait a moment and try “\(String(localized: VerdictBarDispute.label))” again.",
          table: "Voice",
          comment:
            "After tapping “I said it right” on a wrong spoken answer failed. {action} is that button's label."
        ))
    case .counted:
      BarNote(
        LocalizedStringResource(
          "This answer already counted as a mistake.", table: "Voice",
          comment:
            "After the learner tapped “I said it right” on a spoken answer that was already saved as wrong: it still counts as a mistake."
        ), tone: .status)
    case nil:
      nil
    }
  }

  /// Whether the bar asks to send this take's recording, with its button under the ask.
  var asksRecording: Bool {
    isDisputed && [.asked, .sending, .failed].contains(recording)
  }

  /// A wrong verdict's tone until the server takes the miss back.
  func tone(otherwise tone: VerdictTone) -> VerdictTone {
    isDisputed ? .neutral : tone
  }
}

/// A wrong spoken verdict's end: "I said it right" while the dispute can be claimed or is out.
struct SpokenDisputeAction: View {
  let dispute: SpokenTakeDispute

  var body: some View {
    if dispute.showsAction {
      VerdictBarDispute(isBusy: dispute.status == .disputing, action: dispute.dispute)
    }
  }
}

/// The verdict once the server took the miss back: "Not counted", and the bar's one line asks to
/// send this take's recording, until it's sent. Its button is the band's foot
/// (`SpokenRecordingButton`), on its own line under the ask. Focus moves to the new verdict once.
struct SpokenDisputedVerdict: View {
  let dispute: SpokenTakeDispute

  @AccessibilityFocusState private var verdictFocus: Bool
  @AccessibilityFocusState private var sentFocus: Bool
  /// The verdict mark's size (`VerdictBarMark`), so the sent line's check shares its axis and its words their edge.
  @ScaledMetric(relativeTo: .subheadline) private var markSize = 20.0

  var body: some View {
    VerdictBar(tone: .neutral) {
      VerdictBarHeader(Text(SpokenTakeDispute.notCounted), focus: $verdictFocus)

      if dispute.recording == .sent {
        sent
          .padding(.top, 12)
      } else if dispute.asksRecording {
        Text(
          "Our team can listen to this recording and fix how we check speech.", tableName: "Voice",
          comment:
            "After the learner said their spoken answer was right, beside the button that sends their recording. “Check speech” is how we judge a spoken answer."
        )
        .typeStyle(.reading)
        .foregroundStyle(Color(.foreground))
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 12)
      }
    }
    .onAppear {
      if dispute.takesFocus() {
        verdictFocus = true
      }
    }
    .onChange(of: dispute.recording) { _, recording in
      if recording == .sent {
        sentFocus = true
      }
    }
  }

  private var sent: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Image(systemName: "checkmark")
        .frame(width: markSize)
      Text(
        "Recording sent", tableName: "Voice",
        comment: "After the learner sent the recording of their spoken answer to our team.")
    }
    .typeStyle(.reading)
    .foregroundStyle(.mutedForeground)
    .accessibilityElement(children: .combine)
    .accessibilityFocused($sentFocus)
  }
}

/// "Send recording" under a disputed verdict's ask, or its "Try sending again" after a failed send: the
/// band's foot, so it stays in reach while the band's words scroll.
struct SpokenRecordingButton: View {
  let dispute: SpokenTakeDispute

  var body: some View {
    if dispute.asksRecording {
      BusyButton(isBusy: dispute.recording == .sending, action: dispute.sendRecording) {
        if dispute.recording == .failed {
          Text(
            "Try sending again", tableName: "Voice",
            comment:
              "Button that sends the learner's recording to our team again, after the first send failed."
          )
        } else {
          Text(
            "Send recording", tableName: "Voice",
            comment: "Button that sends the recording of the learner's spoken answer to our team."
          )
        }
      }
      .buttonStyle(.outline)
      .controlSize(.regular)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.top, 12)
    }
  }
}

extension BarBand {
  /// A wrong spoken verdict's band: once disputed, "Send recording" is its foot.
  init(
    tone: VerdictTone, arrives: Bool = false, dispute: SpokenTakeDispute?,
    @ViewBuilder content: () -> some View
  ) {
    if let dispute {
      self.init(tone: tone, arrives: arrives, content: content) {
        SpokenRecordingButton(dispute: dispute)
      }
    } else {
      self.init(tone: tone, arrives: arrives, content: content)
    }
  }
}
