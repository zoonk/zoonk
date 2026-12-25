import SwiftUI

extension View {
  /// For a block of a `ZoonkList` after another in its section: the one before keeps the page's gap
  /// under it already, and both keeping it would leave twice the room.
  func followsBlock() -> some View {
    rowInsets(.top, 0)
  }
}
