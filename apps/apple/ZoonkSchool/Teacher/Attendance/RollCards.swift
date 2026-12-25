import SwiftUI

/// The class holds up its cards, any side up, and the phone goes over them. Nothing is saved from here:
/// it only fills in the faces.
struct RollCards: View {
  @Environment(\.dismiss) private var dismiss
  @State private var seen: Set<String> = []

  let roll: Roll
  let done: (Set<String>) -> Void

  var body: some View {
    let count = String(
      localized: "\(seen.count) of \(roll.students.count)", table: "Teacher",
      comment: "How many students are here, of how many in the class.")

    NavigationStack {
      VStack(alignment: .leading, spacing: 0) {
        CardsCamera(
          holders: Dictionary(
            roll.students.compactMap { one in
              one.number.map { ($0, .init(id: one.id, name: one.name.short)) }
            }
          ) { $1 }, read: seen, round: "roll"
        ) { seen.formUnion($0.keys) }

        BigQuantity(count, style: .heroTitle)
          .announcesStatus(count)
          .padding(.vertical, 16)
          .frame(maxWidth: .infinity, alignment: .leading)
          .listRowEdges()
          .pageColumnFrame()
      }
      .taskTitle(Text(verbatim: roll.className))
      .taskClose { CloseButton { dismiss() } }
      .bottomBar {
        Button {
          done(seen)
          dismiss()
        } label: {
          Text(
            "See who’s missing", tableName: "Teacher",
            comment: "[button] Closes the camera and shows which students no card was seen of.")
        }
        .buttonStyle(.mainAction)
      }
    }
  }
}
