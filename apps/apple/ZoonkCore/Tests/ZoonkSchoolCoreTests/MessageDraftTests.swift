import Testing
import ZoonkSchoolCore

/// Whose families a message goes to. One child's news in another family's hands can't be taken back.
struct MessageDraftTests {
  private let ana = MessageDraft.Student(id: "ana", name: "Ana", languages: ["es"])
  private let bo = MessageDraft.Student(id: "bo", name: "Bo", languages: [])
  private let cy = MessageDraft.Student(id: "cy", name: "Cy", languages: ["en", "es"])
  private let away = MessageDraft.Group(id: "away", studentIDs: ["bo", "gone"])

  @Test func itStartsWithTheFewestItCouldBeFor() {
    let students = [ana, bo, cy]
    let one = MessageDraft(students: students, groups: [away], about: "ana")
    #expect(one.chosenIDs == ["ana"])
    #expect(one.isTalk)

    #expect(MessageDraft(students: students, groups: [away], about: nil).chosenIDs == ["bo"])

    var nobody = MessageDraft(students: students, groups: [], about: nil)
    nobody.words = "Hello"
    #expect(nobody.chosenIDs == [])
    #expect(!nobody.canSend)
  }

  @Test func onlyWhoeverIsPickedGetsItUntilItsForEveryone() {
    var draft = MessageDraft(students: [ana, bo, cy], groups: [away], about: "ana")
    draft.pick(["bo", "cy"])
    #expect(draft.chosenIDs == ["bo", "cy"])
    #expect(draft.unreached == [bo])
    #expect(!draft.isTalk)

    draft.who = .everyone
    #expect(draft.chosenIDs == nil)
    #expect(draft.languages == ["es", "en"])
  }

  @Test func aChoiceNeedsTwoAnswersAndEveryMessageItsWords() {
    var draft = MessageDraft.toSchool()
    #expect(!draft.canSend)
    draft.words = " \n"
    #expect(!draft.canSend)
    draft.words = "Which day?"
    #expect(draft.canSend)
    draft.asks = .choice
    draft.answers = ["Monday", " "]
    #expect(!draft.canSend)
    draft.answers = ["Monday", " Friday "]
    #expect(draft.canSend)
    #expect(draft.answersToSend == ["Monday", "Friday"])
  }
}
