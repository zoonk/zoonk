import SwiftUI

/// One for each table. They're the learner's own friends, so nobody is a color or a number.
private struct TableBuddy: View {
  private static let tables: [BuddyKind] = [.beep, .noodle, .zu, .otto]

  let table: Int
  var height = 56.0
  var isHappy = false

  var body: some View {
    BuddyFigure(
      look: BuddyLook(kind: Self.tables[table % Self.tables.count], belt: .black), height: height,
      expression: isHappy ? .cheer : .happy
    )
    .accessibilityHidden(true)
  }
}

private struct TableRow<Content: View>: View {
  let table: Int
  @ViewBuilder let content: Content

  var body: some View {
    HStack(spacing: 12) {
      TableBuddy(table: table).frame(width: 56)
      content
    }
    .padding(12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.muted, in: .rect(cornerRadius: Radius.xl))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Table number \(table + 1)", tableName: "Teacher",
        comment: "A table students sit at, by its number."))
  }
}

/// Each table with its buddy. A tap on a student takes them to the next one.
struct PickTeams: View {
  let students: [Room.Student]
  let teams: [[String]]
  let pick: ([[String]]) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      AccessibilityStack(spacing: 12, stackedSpacing: 8) {
        Text(
          "Who’s at each table", tableName: "Teacher", comment: "Groups of a class in a race."
        )
        .typeStyle(.rowTitle)
        .frame(maxWidth: .infinity, alignment: .leading)

        HStack(spacing: 8) {
          ForEach(RoomRun.fewestTeams...RoomRun.mostTeams, id: \.self) { count in
            ToggleChip(isOn: count == teams.count, kind: .one) {
              pick(Room.split(count, students.map(\.id)))
            } label: {
              Text(count, format: .number)
            }
            .accessibilityLabel(Text("\(count) tables", tableName: "Teacher"))
          }
        }
      }

      ForEach(teams.indices, id: \.self) { table in
        TableRow(table: table) {
          FlowLayout(spacing: 6) {
            ForEach(teams[table], id: \.self) { id in
              if let student = students.first(where: { $0.id == id }) {
                Seat(student: student) { move(id, from: table) }
              }
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
  }

  private func move(_ id: String, from table: Int) {
    var next = teams
    next[table].removeAll { $0 == id }
    next[(table + 1) % teams.count].append(id)
    pick(next)
  }
}

private struct Seat: View {
  let student: Room.Student
  let move: () -> Void

  var body: some View {
    Button(action: move) {
      HStack(spacing: 6) {
        PersonFace(
          person: FacePerson(id: student.personID, initials: student.name.initials), size: 32)
        Text(verbatim: student.name.short).typeStyle(.smallButton)
      }
      .padding(EdgeInsets(top: 4, leading: 4, bottom: 4, trailing: 12))
      .background(Color(.background), in: .capsule)
      .contentShape(.capsule)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(
      Text(
        "Move \(student.name.full) to the next table", tableName: "Teacher",
        comment: "The variable is a student."))
  }
}

/// In a race by hands, how many of each table got it.
struct TableHands: View {
  let run: RoomRun
  let count: (Int) -> Void

  var body: some View {
    VStack(spacing: 8) {
      ForEach(run.teams.indices, id: \.self) { table in
        TableRow(table: table) {
          Text(
            verbatim: run.teams[table].compactMap { id in
              run.room.students.first { $0.id == id }?.name.short
            }.joined(separator: ", ")
          )
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .frame(maxWidth: .infinity, alignment: .leading)

          CountButton(
            label: Text("How many at table \(table + 1) got it?", tableName: "Teacher"),
            count: run.current.hands[table] ?? 0
          ) { count(table) }
        }
      }
    }
  }
}

/// The tables on their way, each on its own line so none hides another. At the end the track stretches
/// to where the furthest got, so they stand at the finish with the flag, the others as far behind as
/// they really are, and every buddy celebrates.
struct RaceTrack: View {
  private static let flag = 28.0

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let places: [Double]
  var isOver = false

  var body: some View {
    let furthest = places.max() ?? 0
    let end = isOver && furthest > 0 ? furthest : 1
    let height = isOver ? 72.0 : 52.0

    VStack(spacing: isOver ? 16 : 6) {
      ForEach(places.indices, id: \.self) { table in
        let share = places[table] / end

        VStack(alignment: .leading, spacing: 0) {
          // The room on both sides moves them, so a buddy and its flag never leave the line.
          Along(share: share) {
            HStack(alignment: .bottom, spacing: 8) {
              TableBuddy(table: table, height: height, isHappy: isOver)
              Image(systemName: "flag.checkered")
                .typeStyle(.section)
                // The buddies don't grow with the text, and neither does what they race for.
                .dynamicTypeSize(.large)
                .frame(width: Self.flag)
                .opacity(isOver && places[table] == furthest && furthest > 0 ? 1 : 0)
            }
          }
          Divider()
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
          Text(
            "Table \(table + 1): \(places[table].formatted(.share()))",
            tableName: "Teacher",
            comment: "How far one table got in a race. The second variable is a share, such as 40%."
          ))
      }
    }
    .animation(reduceMotion ? nil : .easeInOut(duration: 0.7), value: places)
  }
}

/// Its one view as far along the line as `share`.
private struct Along: Layout {
  var share: Double

  var animatableData: Double {
    get { share }
    set { share = newValue }
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let own = subviews.first?.sizeThatFits(.unspecified) ?? .zero
    return CGSize(width: proposal.width ?? own.width, height: own.height)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    guard let one = subviews.first else { return }
    let room = max(0, bounds.width - one.sizeThatFits(.unspecified).width)
    one.place(
      at: CGPoint(x: bounds.minX + room * share, y: bounds.maxY), anchor: .bottomLeading,
      proposal: .unspecified)
  }
}
