import SwiftUI

struct StudiedDayRing: View {
  let studied: Bool
  var isToday = false
  let size: CGFloat
  var isKey = false

  static func status(studied: Bool, isToday: Bool) -> Text {
    if studied {
      Text("Studied", tableName: "Session", comment: "[day-status] A day studied this week")
    } else if isToday {
      Text("Today", tableName: "Home", comment: "The current day of the week")
    } else {
      Text(verbatim: "")
    }
  }

  var body: some View {
    GoalRing(share: studied ? 1 : 0, track: isToday ? .today : .week, size: size, isKey: isKey) {
      if studied, isKey {
        Image(systemName: "checkmark")
          .resizable()
          .scaledToFit()
          .fontWeight(.bold)
          .frame(width: size / 2, height: size / 2)
          .foregroundStyle(.success)
      } else if studied {
        Image(systemName: "checkmark")
          .foregroundStyle(.success)
      }
    }
  }
}
