import SwiftUI

/// How the class did with each question, with nobody's name.
struct RoomEnd: View {
  @Environment(\.dismiss) private var dismiss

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
    }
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

      Button(action: leave) { Text("Done", tableName: "Teacher") }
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
      HStack(spacing: 12) {
        Meter(value: Double(right), total: Double(max(asked.answered, 1)))
          .accessibilityHidden(true)
        DayDetail(
          words: String(
            localized: "\(right) of \(asked.answered)", table: "Teacher",
            comment: "How many students are here, of how many in the class."))
      }
    }
    .accessibilityElement(children: .combine)
  }
}
