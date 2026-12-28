import Testing
import ZoonkSchoolCore

/// Whose families a message goes to. One child's news in another family's hands can't be taken back.
struct MessageDraftTests {
  private let ana = MessageDraft.Student(
    id: "ana", name: "Ana", adults: ["Eva"], languages: ["es"])
  private let bo = MessageDraft.Student(id: "bo", name: "Bo", adults: [], languages: [])
  private let cy = MessageDraft.Student(
    id: "cy", name: "Cy", adults: ["Lu", "Max"], languages: ["en", "es"])

  @Test func itStartsWithTheFewestItCouldBeFor() {
    let away = recipients(away: ["cy", "gone"])
    let one = written(to: away, about: "ana").message(to: away)
    #expect(one?.studentIDs == ["ana"])
    #expect(one?.isTalk == true)

    #expect(written(to: away).message(to: away)?.studentIDs == ["cy"])

    let nobody = recipients(away: nil)
    #expect(written(to: nobody).message(to: nobody) == nil)
  }

  @Test func aMessageNobodyWouldGetDoesntLeave() {
    let onlyBo = recipients(away: ["bo"])
    #expect(written(to: onlyBo).who == .picked)
    #expect(written(to: onlyBo, about: "bo").message(to: onlyBo) == nil)
  }

  @Test func onlyWhoeverIsPickedGetsItUntilItsForEveryone() {
    let away = recipients(away: ["bo"])
    var draft = written(to: away, about: "ana")
    draft.pick(["bo", "cy"])
    #expect(draft.message(to: away)?.studentIDs == ["bo", "cy"])
    #expect(draft.message(to: away)?.isTalk == false)

    draft.who = .everyone
    #expect(draft.message(to: away) != nil)
    #expect(draft.message(to: away)?.studentIDs == nil)
  }

  /// A child marked away came in while the message was open: the button says "1 away today" now.
  @Test func aFamilyWhoseChildCameInDoesntHearTheyreAway() {
    let draft = written(to: recipients(away: ["ana", "bo"]))
    #expect(draft.message(to: recipients(away: ["ana"]))?.studentIDs == ["ana"])

    let everyoneCame = recipients(away: nil)
    #expect(draft.message(to: everyoneCame) == nil)
    #expect(draft.hasLostItsGroup(in: everyoneCame))
  }

  @Test func aGroupThatCameWhileItWasOpenCanBeWrittenTo() {
    var draft = written(to: recipients(away: nil))
    draft.who = .group("away")
    #expect(draft.message(to: recipients(away: ["cy"]))?.studentIDs == ["cy"])
  }

  @Test func aChoiceNeedsTwoAnswersAndEveryMessageItsWords() {
    var draft = MessageDraft(to: nil)
    #expect(draft.message(to: nil) == nil)
    draft.words = " \n"
    #expect(draft.message(to: nil) == nil)
    draft.words = "Which day?"
    #expect(draft.message(to: nil)?.isTalk == false)
    draft.asks = .choice
    draft.answers = ["Monday", " "]
    #expect(draft.message(to: nil) == nil)
    draft.answers = ["Monday", " Friday "]
    #expect(draft.message(to: nil)?.answers == ["Monday", "Friday"])
  }

  private func recipients(away: [String]?) -> MessageDraft.Recipients {
    .init(students: [ana, bo, cy], groups: away.map { [.init(id: "away", studentIDs: $0)] } ?? [])
  }

  private func written(
    to recipients: MessageDraft.Recipients, about studentID: String? = nil
  ) -> MessageDraft {
    var draft = MessageDraft(to: recipients, about: studentID)
    draft.words = "Hello"
    return draft
  }
}
