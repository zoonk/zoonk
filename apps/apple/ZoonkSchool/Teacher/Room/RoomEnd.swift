import SwiftUI

/// How the class did with each question, with nobody's name.
struct RoomEnd: View {
  @Environment(\.dismiss) private var dismiss

  @State private var share: Double?

  let run: RoomRun
  let store: RoomStore

  var body: some View {
    ZoonkList {
      Section { PageHeader(run.set.title).listBlock() }
      Section { if store.isWaiting(run) { SavedOnDevice().listBlock() } }
      Section { if run.isRace { RaceTrack(places: run.places, isOver: true).listBlock() } }

      Section {
        if !run.isTest, !run.countsTables {
          VStack(alignment: .leading, spacing: 20) {
            ForEach(run.asked.filter(\.isShown)) { asked in
              if let question = run.find(asked.id) { result(asked, question) }
            }
          }
          .listBlock()
        }
      }

      if let share, !store.isWaiting(run) { ClassGoalLine(share: share) }
    }
    // What still waited here counts too, once it's sent.
    .task(id: store.isWaiting(run)) { if !run.isTest { share = await store.goal(after: run) } }
    .taskTitle(Text(verbatim: run.room.className))
    .taskClose { CloseButton { leave() } }
    .bottomBar {
      if !run.isTest {
        Button {
          store.close()
        } label: {
          Text(
            "Ask more", tableName: "Teacher", comment: "[button] Asks a class more questions.")
        }
        .buttonStyle(.outline)
      }

      Button(action: leave) {
        Text(
          "Done", tableName: "Teacher",
          comment: "[button] Ends what a person was doing and closes it.")
      }
      .buttonStyle(.mainAction)
    }
  }

  private func leave() {
    dismiss()
    store.close()
  }

  private func result(_ asked: AskedQuestion, _ question: RoomQuestion) -> some View {
    let right = asked.bars(question)[question.right]

    return VStack(alignment: .leading, spacing: 8) {
      LessonTextBlocks(question.question).typeStyle(.body)
      if asked.answered > 0 {
        HStack(spacing: 12) {
          Meter(value: Double(right), total: Double(asked.answered))
            .accessibilityHidden(true)
          DayDetail(
            words: String(
              localized: "\(right) of \(asked.answered)", table: "Teacher",
              comment: "How many students got a question right, of how many answered."))
        }
      }
    }
    .accessibilityElement(children: .combine)
  }
}
