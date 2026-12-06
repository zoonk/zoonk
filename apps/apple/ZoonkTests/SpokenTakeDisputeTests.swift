import XCTest

@testable import Zoonk

@MainActor
final class SpokenTakeDisputeTests: XCTestCase {
  private let audio = Data([1, 2, 3])

  func testADisputedTakeAsksForItsRecordingAndKeepsItsAudioUntilItsSent() async throws {
    let server = DisputeServer(
      disputes: [.done(.disputed(wantsRecording: true))], sends: [.done(true)])
    let dispute = SpokenTakeDispute(takeId: "take", audio: audio, requests: server.requests)
    var disputed = 0
    dispute.onDisputed = { disputed += 1 }

    dispute.dispute()
    dispute.dispute()
    XCTAssertEqual(dispute.status, .disputing)
    XCTAssertTrue(dispute.showsAction, "pending, it can't be tapped twice")
    await dispute.settled()

    XCTAssertEqual(server.disputed, ["take"])
    XCTAssertEqual(dispute.status, .disputed)
    XCTAssertFalse(dispute.showsAction)
    XCTAssertEqual(dispute.recording, .asked)
    XCTAssertEqual(dispute.audio, audio)
    XCTAssertEqual(disputed, 1)

    dispute.sendRecording()
    XCTAssertEqual(dispute.recording, .sending)
    try await sent(dispute)

    XCTAssertEqual(server.sent, [audio], "the take's own bytes")
    XCTAssertEqual(dispute.recording, .sent)
    XCTAssertNil(dispute.audio)
  }

  func testWithoutTheServerWantingTheRecordingTheAskIsAbsentAndTheAudioGoes() async {
    let server = DisputeServer(disputes: [.done(.disputed(wantsRecording: false))])
    let dispute = SpokenTakeDispute(takeId: "take", audio: audio, requests: server.requests)

    dispute.dispute()
    await dispute.settled()

    XCTAssertEqual(dispute.status, .disputed)
    XCTAssertNil(dispute.recording)
    XCTAssertNil(dispute.audio)
  }

  func testATakeThatAlreadyCountedKeepsItsVerdictAndDropsTheAction() async {
    let server = DisputeServer(disputes: [.done(.counted)])
    let dispute = SpokenTakeDispute(takeId: "take", audio: audio, requests: server.requests)
    var disputed = 0
    dispute.onDisputed = { disputed += 1 }

    dispute.dispute()
    await dispute.settled()

    XCTAssertEqual(dispute.status, .counted)
    XCTAssertEqual(dispute.notice, .counted, "the bar says the answer already counted")
    XCTAssertFalse(dispute.showsAction)
    XCTAssertNil(dispute.recording)
    XCTAssertNil(dispute.audio)
    XCTAssertEqual(disputed, 0)

    dispute.release()
    XCTAssertNil(dispute.notice, "the note goes with the verdict")
  }

  func testAFailedDisputeGivesTheActionBackAndSaysSoUntilItsTappedAgain() async {
    let server = DisputeServer(disputes: [
      .failed(.network), .done(.disputed(wantsRecording: true)),
    ])
    let dispute = SpokenTakeDispute(takeId: "take", audio: audio, requests: server.requests)

    dispute.dispute()
    await dispute.settled()
    XCTAssertEqual(dispute.status, .open)
    XCTAssertEqual(dispute.notice, .failed)
    XCTAssertTrue(dispute.showsAction)
    XCTAssertEqual(dispute.audio, audio)

    dispute.dispute()
    XCTAssertNil(dispute.notice, "a new tap clears the old failure")
    await dispute.settled()
    XCTAssertEqual(server.disputed, ["take", "take"])
    XCTAssertEqual(dispute.status, .disputed)
  }

  func testAFailedSendOffersTryAgainWithTheSameBytes() async throws {
    let server = DisputeServer(
      disputes: [.done(.disputed(wantsRecording: true))], sends: [.failed(.network), .done(true)])
    let dispute = SpokenTakeDispute(takeId: "take", audio: audio, requests: server.requests)
    dispute.dispute()
    await dispute.settled()

    dispute.sendRecording()
    try await sent(dispute)
    XCTAssertEqual(dispute.recording, .failed)
    XCTAssertEqual(dispute.audio, audio)

    dispute.sendRecording()
    try await sent(dispute)
    XCTAssertEqual(server.sent, [audio, audio])
    XCTAssertEqual(dispute.recording, .sent)
  }

  func testARecordingTheServerNoLongerWantsDropsTheAsk() async throws {
    let server = DisputeServer(
      disputes: [.done(.disputed(wantsRecording: true))], sends: [.done(false)])
    let dispute = SpokenTakeDispute(takeId: "take", audio: audio, requests: server.requests)
    dispute.dispute()
    await dispute.settled()

    dispute.sendRecording()
    try await sent(dispute)

    XCTAssertNil(dispute.recording)
    XCTAssertNil(dispute.audio)
  }

  func testLeavingTheBarDropsTheAudioTheActionAndTheAsk() async {
    let open = SpokenTakeDispute(
      takeId: "open", audio: audio, requests: DisputeServer(disputes: []).requests)
    open.release()
    open.dispute()
    XCTAssertFalse(open.showsAction)
    XCTAssertEqual(open.status, .open)
    XCTAssertNil(open.audio)

    let server = DisputeServer(disputes: [.done(.disputed(wantsRecording: true))])
    let asked = SpokenTakeDispute(takeId: "asked", audio: audio, requests: server.requests)
    asked.dispute()
    await asked.settled()
    asked.release()
    asked.sendRecording()

    XCTAssertNil(asked.recording)
    XCTAssertNil(asked.audio)
    XCTAssertTrue(server.sent.isEmpty)
  }

  func testADisputeOutWhenTheBarGoesStillTakesTheMissBack() async {
    let server = DisputeServer(disputes: [.done(.disputed(wantsRecording: true))])
    let dispute = SpokenTakeDispute(takeId: "take", audio: audio, requests: server.requests)
    var disputed = 0
    dispute.onDisputed = { disputed += 1 }

    dispute.dispute()
    dispute.release()
    await dispute.settled()

    XCTAssertEqual(disputed, 1)
    XCTAssertEqual(dispute.status, .disputed)
    XCTAssertNil(dispute.recording, "nothing left to send")
  }

  private func sent(_ dispute: SpokenTakeDispute) async throws {
    _ = try await waitForTestCondition("The recording's send never ended") {
      dispute.recording != .sending
    }
  }
}

extension SpokenTakeDispute.Answer {
  static func disputed(wantsRecording: Bool) -> Self {
    Self(isDisputed: true, wantsRecording: wantsRecording)
  }

  static let counted = Self(isDisputed: false, wantsRecording: false)
}

@MainActor
final class DisputeServer {
  private var disputes: [MutationResult<SpokenTakeDispute.Answer>]
  private var sends: [MutationResult<Bool>]
  private(set) var disputed: [String] = []
  private(set) var sent: [Data] = []

  init(
    disputes: [MutationResult<SpokenTakeDispute.Answer>], sends: [MutationResult<Bool>] = []
  ) {
    self.disputes = disputes
    self.sends = sends
  }

  var requests: SpokenTakeDispute.Requests {
    SpokenTakeDispute.Requests(
      dispute: { takeId in
        self.disputed.append(takeId)
        return self.disputes.removeFirst()
      },
      send: { _, audio in
        self.sent.append(audio)
        return self.sends.removeFirst()
      })
  }
}
