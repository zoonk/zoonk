import SwiftUI

/// Over a student's own places: who they are at one end, and the raised hand at the other. Whose
/// school it is they know.
struct StudentBar: ToolbarContent {
  let person: PersonHere

  var body: some ToolbarContent {
    ToolbarItem(placement: .topBarLeading) { AccountMenu(person: person, edge: .leading) }
      .sharedBackgroundVisibility(.hidden)
    ToolbarItem(placement: .topBarTrailing) { RaisedHand() }
  }
}

/// Asks for a person, in the same corner of every page and task. A child raises a hand for this
/// already, and a grown-up has no picture of one.
struct RaisedHand: View {
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  var body: some View {
    let isForAdult = sessions.current?.who.isGrownUp == true

    Button {
      router.open(AskToTalkPage())
    } label: {
      if isForAdult {
        Image(systemName: "heart")
      } else {
        StickerImage(name: PictureKind.askAdult.sticker).frame(width: 28, height: 28)
      }
    }
    .accessibilityLabel(
      isForAdult
        ? Text(
          "Talk to somebody", tableName: "Study",
          comment:
            "Where a grown-up student asks for a person at their college to talk to, with no reason asked."
        )
        : Text(
          "Ask an adult to come", tableName: "Study",
          comment:
            "Read aloud on a picture of a raised hand: where a child asks for an adult at school, with no reason asked."
        ))
  }
}

extension View {
  /// On a page opened from a student's own places. Nobody else's has one.
  func raisesHand(for person: SchoolPerson) -> some View {
    toolbar {
      if person.kind == .student {
        ToolbarItem(placement: .topBarTrailing) { RaisedHand() }
      }
    }
  }
}

/// A student's own lines in the menu under their face.
struct StudentMenuItems: View {
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  var body: some View {
    let who = sessions.current?.who
    let hasLessons = sessions.here.school?.hasLessons != false

    // A buddy is there to do lessons with, until they're grown up.
    if hasLessons, who?.isGrownUp != true {
      Button {
        router.show(sheet: BuddySheet())
      } label: {
        Label {
          Text("Your buddy", tableName: "Buddy", comment: "Title of the buddy editor")
        } icon: {
          Image(systemName: "face.smiling")
        }
      }
    }
    if hasLessons, who?.isYoung == true {
      Button {
        router.open(SubjectsPage())
      } label: {
        Label {
          Text(SchoolPlace.subjects.title)
        } icon: {
          Image(systemName: SchoolPlace.subjects.symbol)
        }
      }
    }
  }
}
