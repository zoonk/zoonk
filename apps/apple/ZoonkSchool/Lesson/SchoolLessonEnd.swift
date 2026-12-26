import SwiftUI

/// What was done, and the subject's next lesson or, after its last, the course's certificate.
struct SchoolLessonEnd: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var opening = OneChange()

  let title: String
  let completion: LessonPlayerState.Completion
  let finish: () -> Void
  let close: () -> Void

  private var certificate: EarnedCertificate? { completion.summary?.certificate }

  var body: some View {
    Group {
      if let certificate {
        StudyEnd(title: LocalizedStringResource("Your certificate is ready", table: "Study")) {
          DrawnCertificate(certificate: certificate)
        }
      } else {
        StudyEnd(
          title: title, marks: completion.summary?.marks, next: completion.summary?.next?.title)
      }
    }
    .toolbar(removing: .title)
    .bottomBar(note: note) { actions }
    .onVisitEnd { opening.leave() }
  }

  private var note: BarNote? {
    if completion.status == .failed {
      BarNote(LocalizedStringResource("Your lesson isn’t saved yet", table: "Player"))
    } else if opening.problem != nil {
      BarNote(NotSavedLine.words)
    } else {
      nil
    }
  }

  @ViewBuilder private var actions: some View {
    switch completion.status {
    case .ready:
      Button(action: finish) { Text("Finish", tableName: "Player") }
        .buttonStyle(.mainAction)
    case .failed:
      Button(action: finish) { Text("Try again", tableName: "Player") }
        .buttonStyle(.mainAction)
    case .saving:
      BusyButton(isBusy: true, action: close) { DoneLabel() }
        .buttonStyle(.mainAction)
    case .saved:
      if let certificate {
        doneBeside
        Button {
          router.open(CertificatePage(code: certificate.code))
        } label: {
          Text("Open certificate", tableName: "Study")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      } else if let next = completion.summary?.next {
        doneBeside
        BusyButton(isBusy: opening.running != nil) {
          open(next)
        } label: {
          Text("Next lesson", tableName: "Player")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      } else {
        Button(action: close) { DoneLabel() }
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
      }
    }
  }

  private var doneBeside: some View {
    Button(action: close) { DoneLabel() }
      .buttonStyle(.outline)
  }

  private func open(_ next: LessonCompletionSummary.Next) {
    let student = dependencies.student

    opening.run("next", next.lesson) {
      await student.openLesson(next.lesson, key: $0)
    } then: {
      router.openNext(SchoolLesson(assignmentID: $0))
    }
  }
}
