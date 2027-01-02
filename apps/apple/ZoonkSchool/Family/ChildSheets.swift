import SwiftUI
import ZoonkSchoolsAPI

extension LocalizedStringResource {
  static var notSaved: LocalizedStringResource {
    LocalizedStringResource("That didn’t save. Try again.", table: "Family")
  }
}

/// A word to one of the child's teachers, in the family's own language.
struct WriteToTeacherPage: SchoolPage {
  let childID: String
  let teacherID: String
  let teacher: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WriteToTeacherSheet(page: self) }
}

private struct WriteToTeacherSheet: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let page: WriteToTeacherPage

  @State private var writing = TalkWriting()

  var body: some View {
    FormSheet(
      title: Text(verbatim: page.teacher), action: Text("Send", tableName: "Family"),
      isBusy: writing.isSending, canSend: writing.canSend,
      problem: writing.problem == nil ? nil : AnswerProblem.notSent.words, send: send
    ) {
      WordsField(
        text: $writing.words, label: Text("Your message", tableName: "Family"),
        limit: TalkWriting.mostWords, lines: 4...8)

      KeptNote()
    }
    .onDisappear { writing.leave() }
  }

  private func send() {
    writing.send { words, key in
      await dependencies.family.write(
        words, to: page.teacherID, about: page.childID, key: key)
    } then: { deliveryID in
      router.open(TalkPage(deliveryID: deliveryID))
    }
  }
}
