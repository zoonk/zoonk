import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

/// A tired parent with a bad signal: an answer that got through twice, or a "looking for your child"
/// that opens over another page, is what can go wrong.
@MainActor
struct AnswerFlowTests {
  private let school = FakeSchool()

  @Test func oneThatNeverGotAnAnswerSaysSoAndGoesAgainAsTheSameOne() async throws {
    let flow = AnswerFlow(school)
    school.fails = true
    flow.choose("sick")
    try await until { flow.doing == nil }
    #expect(flow.problem == .notSent)

    school.fails = false
    flow.choose("sick")
    try await until { flow.doing == nil }
    #expect(flow.problem == nil)
    #expect(school.answered[0].key == school.answered[1].key)

    // Another answer is another one, whatever became of the first.
    flow.choose("later")
    try await until { school.answered.count == 3 && flow.doing == nil }
    #expect(school.answered[2].key != school.answered[1].key)
  }

  @Test func somebodyWhoLeftIsNotTakenToAPageTheyDidntAskFor() async throws {
    let flow = AnswerFlow(school)
    school.after = .looking
    var opened = 0
    flow.choose("unknown") { if $0 == .looking { opened += 1 } }
    try await until { flow.doing == nil }
    #expect(opened == 1)

    school.isHeld = true
    flow.choose("unknown") { _ in opened += 1 }
    flow.choose("sick")
    try await until { school.answered.count == 2 }
    flow.leave()
    school.isHeld = false
    try await until { flow.doing == nil }
    #expect(opened == 1)
    #expect(school.answered.count == 2)
  }

  @Test func wordsStayUntilTheSchoolHasThem() async throws {
    let flow = AnswerFlow(school)
    flow.words = " Her aunt has her "
    school.fails = true
    flow.say()
    try await until { flow.doing == nil }
    #expect(flow.words == " Her aunt has her ")

    school.fails = false
    flow.say()
    try await until { flow.doing == nil }
    #expect(flow.words.isEmpty)
    #expect(school.answered.last?.answer == FamilyAnswer(words: "Her aunt has her"))
  }

  @Test func aVoiceIsLookedAtBeforeItGoesAndGoesEvenWhenNobodyCouldWriteItDown() async throws {
    let flow = AnswerFlow(school)
    school.spoken = SpokenWords(choice: "sick", words: "She has a fever")
    flow.hear(.voice(Data([1])))
    try await until { flow.doing == nil }
    #expect(school.answered.isEmpty)
    #expect(flow.words == "She has a fever")
    #expect(flow.heard?.choice == "sick")

    flow.say()
    try await until { flow.doing == nil }
    #expect(
      school.answered.last?.answer
        == FamilyAnswer(choice: "sick", words: "She has a fever", voice: FakeSchool.kept))
    #expect(!flow.canSay)

    school.spoken = nil
    flow.hear(.voice(Data([2])))
    try await until { flow.doing == nil }
    #expect(flow.canSay)
    flow.say()
    try await until { flow.doing == nil }
    #expect(school.answered.last?.answer == FamilyAnswer(voice: FakeSchool.kept))
  }

  /// The page got there and the word that it did got lost, which nobody at either end can see.
  @Test func aPageWhoseAnswerGotLostIsNeverAtTheSchoolTwice() async throws {
    let flow = AnswerFlow(school)
    school.loses = 1
    flow.send([page(1)])
    try await until { flow.doing == nil }
    #expect(flow.problem == .fileNotSent)
    flow.sendAgain()
    try await until { flow.doing == nil }
    #expect(flow.problem == nil)
    #expect(!flow.hasUnsent)
    #expect(school.papers == ["paper-1"])

    // Or they pick it again.
    school.loses = 1
    flow.send([page(2)])
    try await until { flow.doing == nil }
    flow.send([page(2)])
    try await until { flow.doing == nil }
    #expect(!flow.hasUnsent)
    #expect(school.papers == ["paper-1", "paper-2"])
  }

  @Test func aPageThatCantGoTakesNoOtherWithIt() async throws {
    let flow = AnswerFlow(school)
    school.unusable = SchoolRefusal(code: "REFUSED", reason: "unreadable")
    flow.send([page(1), { .tooBig }, page(2)])
    try await until { flow.doing == nil }
    #expect(school.papers == ["paper-1"])
    #expect(flow.problem == .fileTooBig)
    // Neither would ever get through, so neither is offered again.
    #expect(!flow.hasUnsent)
  }

  private func page(_ number: UInt8) -> @Sendable () async -> PickedFile {
    { .ready(FileToSend(name: "photo.jpg", type: "image/jpeg", data: Data([number]))) }
  }

  @Test func aTimeSomebodyElseTookSaysSoAndReadsTheTimesAgain() async throws {
    let flow = AnswerFlow(school)
    school.booking = SchoolRefusal(code: "REFUSED", reason: "taken")
    var rereads = 0
    flow.book("ten") { rereads += 1 }
    try await until { flow.doing == nil }
    #expect(flow.problem == .timeTaken)
    #expect(rereads == 1)
  }
}

/// One change of a family's, such as whom they ask the office to add.
@MainActor
struct OneChangeTests {
  @Test func aChangeSentAgainAsItWasIsTheSameOne() async throws {
    let change = OneChange()
    var keys: [UUID] = []
    let failing: @MainActor (UUID) async -> MutationResult<SchoolAnswer<Int>> = {
      keys.append($0)
      return .failed(.network)
    }
    change.run("adult", "Nora", failing)
    change.run("adult", "Nora", failing)
    try await until { change.running == nil }
    #expect(change.problem == .failed)
    #expect(keys.count == 1)

    change.run("adult", "Nora", failing)
    try await until { change.running == nil }
    change.run("adult", "Ines", failing)
    try await until { change.running == nil }
    #expect(keys[0] == keys[1])
    #expect(keys[1] != keys[2])
  }

  @Test func whatsTypedWhileAMessageGoesIsNotLost() async throws {
    let (talk, school) = (TalkWriting(), FakeSchool())
    school.isHeld = true
    talk.words = "Thank you"
    for _ in 0..<2 {
      talk.send { await school.answer(FamilyAnswer(words: $0), key: $1) }
    }
    try await until { school.answered.count == 1 }
    talk.words = "Thank you. One more thing"
    school.isHeld = false
    try await until { !talk.isSending }
    #expect(school.answered.map(\.answer.words) == ["Thank you"])
    #expect(talk.words == "Thank you. One more thing")
  }
}

/// Anybody may hold a forwarded link, and any page can open the app with one.
@MainActor
struct MessageLinkTests {
  @Test func aLinkOpensItsMessageAloneAndKnowsWhenItsOver() async throws {
    #expect(MessageLink("a b\n").state == .gone)
    #expect(MessageLink("").authenticatedSession == nil)

    let link = MessageLink("abcDEF_1-2")
    let cache = SessionCache(session: link)
    #expect(link.authenticatedSession?.door == .message)

    let saved = await cache.change { _ in try await link.noticing { 1 } }
    #expect(link.state == .open)
    if case .done(.done(1)) = saved {} else { Issue.record("Expected it saved") }

    _ = await cache.change { _ -> Int in
      try await link.noticing { throw SchoolRefusal(code: "REFUSED", reason: "linkEnded") }
    }
    #expect(link.state == .ended)
  }
}

struct FamilyRulesTests {
  @Test func anAbsenceNeverEndsBeforeItStartsNorGoesPastWhatASchoolTakes() {
    let day = 86_400.0
    let today = Date(timeIntervalSince1970: 20_000 * day)
    var away = AwayDays(today: today)
    away.start(on: today.addingTimeInterval(3 * day))
    #expect(away.ends == away.starts)
    away.end(on: today.addingTimeInterval(90 * day))
    #expect(away.ends == today.addingTimeInterval(16 * day))
    away.start(on: today)
    #expect(away.ends == today.addingTimeInterval(13 * day))
  }

  @Test func aCommentIsReadInTheFamilysLanguageOnlyWhileItsStillTheSame() {
    let told = [TeacherWords.Translated(original: "Good", subjectKey: "math", words: "جيد")]
    let read = { (comment: String?) in
      TeacherWords(
        comment: comment, writtenIn: "en", subjectKey: "math", translated: told, into: "ar")
    }
    #expect(read("Good")?.words == "جيد")
    #expect(read("Good")?.language == "ar")
    #expect(read("Very good")?.words == "Very good")
    #expect(read("Very good")?.language == "en")
    #expect(read(nil) == nil)
  }

  @Test func aMeetingsDayIsTheSchools() throws {
    // 23:30 and 00:30 in Lisbon are two days there, and one in Portland.
    let first = try Date("2027-01-10T23:30:00Z", strategy: .iso8601)
    let slots = [
      MeetingSlot(id: "b", startsAt: first.addingTimeInterval(3600)),
      MeetingSlot(id: "a", startsAt: first),
    ]
    #expect(
      MeetingSlot.byDay(slots, timeZone: "Europe/Lisbon").map { $0.map(\.id) } == [["a"], ["b"]])
    #expect(
      MeetingSlot.byDay(slots, timeZone: "America/Los_Angeles").map { $0.map(\.id) } == [
        ["a", "b"]
      ])
  }

  @Test func daysAreSquaresByWeekWithOnlyTheWeekdaysThereAre() {
    // A Thursday, a Friday and the next Monday.
    let days = [("2026-12-24", "here"), ("2026-12-25", "away"), ("2026-12-28", "late")]
    let read = DaySquares(days.map { (date: $0.0, state: $0.1) }, firstWeekday: 1)
    #expect(read.weeks == 2)
    #expect(read.rows == 3)
    #expect(read.squares.map(\.week) == [0, 0, 1])
    #expect(read.squares.map(\.row) == [1, 2, 0])
  }

  @Test func wordsStartOnTheirOwnSide() {
    #expect(["ar", "fa", "ur", "he"].allSatisfy(isWrittenFromTheRight))
    #expect(!["en", "pt", "ht", "hi", "ja"].contains(where: isWrittenFromTheRight))
  }
}

@MainActor
private func until(_ isTrue: () -> Bool) async throws {
  for _ in 0..<5_000 where !isTrue() { await Task.yield() }
  try #require(isTrue())
}

@MainActor
private final class FakeSchool: FamilyAnswering {
  static let kept = StoredFile(pathname: "voice", proof: "proof")

  var after = AfterAnswer.known
  var fails = false
  var isHeld = false
  var spoken: SpokenWords?
  var booking: SchoolRefusal?
  /// Said of the first page alone.
  var unusable: SchoolRefusal?
  /// How many answers it saves and the phone never hears about.
  var loses = 0
  private(set) var papers: [String] = []
  private var uploads = 0
  private(set) var answered: [(answer: FamilyAnswer, key: UUID)] = []

  func answer(_ answer: FamilyAnswer, key: UUID) async -> MutationResult<SchoolAnswer<AfterAnswer>>
  {
    answered.append((answer, key))
    while isHeld { await Task.yield() }
    if let paper = answer.file?.pathname, !papers.contains(paper) { papers.append(paper) }
    if loses > 0 {
      loses -= 1
      return .failed(.network)
    }
    return fails ? .failed(.network) : .done(.done(after))
  }

  /// Each upload is another file to it, whatever is in it.
  func keep(_ file: FileToSend) async -> MutationResult<SchoolAnswer<StoredFile>> {
    if file.type == "audio/mp4" { return .done(.done(Self.kept)) }
    if let unusable {
      self.unusable = nil
      return .done(.refused(unusable))
    }
    uploads += 1
    return .done(.done(StoredFile(pathname: "paper-\(uploads)", proof: "proof")))
  }

  func hear(_ voice: FileToSend) async -> MutationResult<SchoolAnswer<SpokenWords>> {
    spoken.map { .done(.done($0)) } ?? .failed(.unavailable)
  }

  func book(_ slotID: String?, key: UUID) async -> MutationResult<SchoolAnswer<Bool>> {
    booking.map { .done(.refused($0)) } ?? .done(.done(true))
  }
}
