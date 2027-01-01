import SwiftUI

/// What was done, and what follows it: the next one on the student's own path, the subject's next lesson
/// or, after its last, the course's certificate.
struct SchoolLessonEnd: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var opening = OneChange()

  let assignmentID: String
  let title: String
  /// For a child who doesn't read yet, whose buttons are marks to the end.
  let isHeard: Bool
  let completion: LessonPlayerState.Completion
  let finish: () -> Void
  let close: () -> Void

  private var certificate: EarnedCertificate? { completion.summary?.certificate }
  private var onPath: NextOnPath { dependencies.student.nextOnPath[assignmentID].value ?? .offPath }

  /// What the buttons lead to, by its name and picture.
  private var following: (title: String, picture: WirePicture?, kind: PictureKind)? {
    switch onPath {
    case .stop(let stop): (stop.title, stop.picture, stop.kind.picture)
    case .over: nil
    case .offPath: completion.summary?.next.map { ($0.title, $0.picture, .lesson) }
    }
  }

  var body: some View {
    Group {
      if let certificate {
        StudyEnd(title: LocalizedStringResource("Your certificate is ready", table: "Study")) {
          DrawnCertificate(certificate: certificate)
        }
      } else {
        StudyEnd(title: title) {
          if let marks = completion.summary?.marks { StudyEndMarks(marks: marks) }
          // A child who doesn't read yet has only what they can hear or know by its picture.
          if !isHeard, let share = completion.summary?.classShare {
            ClassGoal(
              share: share, hasBuddies: dependencies.sessions.current?.who.isTeen != true
            )
            .frame(maxWidth: 384)
            .padding(.top, 8)
          }
        } foot: {
          if let next = following {
            HStack(spacing: 12) {
              ArtView(art: .topic(next.picture, kind: next.kind), side: 48)
              Text(withSigns: next.title).typeStyle(.rowTitle)
            }
            .fixedSize(horizontal: false, vertical: true)
          }
        }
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
      Button(action: finish) {
        Text("Finish", tableName: "Player", comment: "[finish-button] Ends a lesson.")
      }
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
          label(Text("Open certificate", tableName: "Study"), mark: "rosette")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      } else if case .stop(let next) = onPath {
        doneBeside
        Button {
          router.openNext(next)
        } label: {
          label(NextLabel.words, mark: "arrow.right")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      } else if onPath == .offPath, let next = completion.summary?.next {
        doneBeside
        BusyButton(isBusy: opening.running != nil) {
          open(next)
        } label: {
          label(Text("Next lesson", tableName: "Player"), mark: "arrow.right")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      } else {
        Button(action: close) { label(DoneLabel.words, mark: "house") }
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
      }
    }
  }

  private var doneBeside: some View {
    Button(action: close) { label(DoneLabel.words, mark: "house") }
      .buttonStyle(.outline)
  }

  @ViewBuilder private func label(_ words: Text, mark: String) -> some View {
    if isHeard {
      Image(systemName: mark).fontWeight(.semibold).accessibilityLabel(words)
    } else {
      words
    }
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
