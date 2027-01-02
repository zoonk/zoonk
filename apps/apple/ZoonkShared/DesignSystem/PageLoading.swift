import SwiftUI

struct PageLoading: View {
  var body: some View {
    GeometryReader { proxy in
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(.trailing, PaneSpace(proxy).lonePageInset)
    }
    .ignoresStaleKeyboard()
  }
}
