import SwiftUI

/// A day of the learner's week: the full ring with a check once it's studied, else the plain one,
/// with the caller's `mark` inside. As a `key`, the mark in a row, it holds only the caller's `mark`.
struct StudiedDayRing<Mark: View>: View {
  let studied: Bool
  var isToday = false
  let size: CGFloat
  var isKey = false
  @ViewBuilder var mark: Mark

  var body: some View {
    GoalRing(share: studied ? 1 : 0, track: isToday ? .today : .standard, size: size, isKey: isKey)
    {
      if studied, !isKey {
        Image(systemName: "checkmark")
          .foregroundStyle(.success)
      } else {
        mark
      }
    }
  }
}

extension StudiedDayRing where Mark == EmptyView {
  init(studied: Bool, isToday: Bool = false, size: CGFloat, isKey: Bool = false) {
    self.init(studied: studied, isToday: isToday, size: size, isKey: isKey) { EmptyView() }
  }
}
