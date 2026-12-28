import SwiftUI
import ZoonkSchoolsAPI

/// The last thing said in a talk, in a row about it, and whether it was whoever is reading.
struct LastWords: View {
  let talk: ListedTalk

  var body: some View {
    HStack(spacing: 4) {
      if talk.isMine, talk.audience == nil {
        Text(
          "You:", tableName: "Messages",
          comment:
            "Before the last message of a conversation in a list, when the reader wrote it."
        )
        .fixedSize()
      }
      Text(verbatim: talk.words)
        .foregroundStyle(talk.isNew ? Color(.foreground) : .mutedForeground)
        .fontWeight(talk.isNew ? .medium : nil)
        .lineLimit(1)
        .writtenIn(talk.language)
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
  }
}

/// When it was said, by the school's clock: the time today, and the day before that. A dot is for
/// something they haven't read.
struct LastWhen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let talk: ListedTalk
  let timeZone: String

  var body: some View {
    let zone = TimeZone(identifier: timeZone) ?? .gmt
    let isToday =
      PlanDate.today(talk.at, in: zone) == PlanDate.today(dependencies.clock.now, in: zone)

    HStack(spacing: 6) {
      if talk.isNew {
        Circle()
          .fill(Color(.foreground))
          .frame(width: 8, height: 8)
          .accessibilityLabel(
            Text("New", tableName: "Messages", comment: "A message nobody read yet."))
      }
      DayDetail(
        words: isToday
          ? SchoolDay.time(talk.at, in: timeZone) : SchoolDay.day(talk.at, in: timeZone))
    }
    .fixedSize()
  }
}
