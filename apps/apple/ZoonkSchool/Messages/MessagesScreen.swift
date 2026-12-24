import SwiftUI

/// What the school and a family wrote to each other.
struct MessagesScreen: View {
  var body: some View {
    PlacePage(.messages) {
      Section { StartWriting().listBlock() }
    }
  }
}
