import SwiftUI

struct AccountToolbarButton: View {
  @Environment(SessionStore.self) private var session

  let action: () -> Void

  var body: some View {
    // The bar draws a label's title in place of an icon that isn't an image, so the avatar is the
    // button's label and its name is spoken.
    Button(action: action) {
      AccountAvatar(user: session.account?.user, size: 28)
    }
    .accessibilityLabel(
      Text("Account", tableName: "Account", comment: "Accessibility label for the account button"))
  }
}

struct AccountAvatar: View {
  let user: AccountUser?
  let size: CGFloat

  var body: some View {
    Group {
      if let imageURL {
        AsyncImage(url: imageURL) { phase in
          switch phase {
          case .success(let image):
            image.resizable().scaledToFill()
          case .empty, .failure:
            fallback
          @unknown default:
            fallback
          }
        }
      } else {
        fallback
      }
    }
    .frame(width: size, height: size)
    .background(.muted, in: Circle())
    .clipShape(Circle())
    .overlay { Circle().strokeBorder(.border, lineWidth: 1) }
    .contentShape(Circle())
  }

  private var imageURL: URL? {
    user?.image.flatMap(URL.init(string:))
  }

  @ViewBuilder
  private var fallback: some View {
    if let user {
      Text(getInitial(user: user))
        .typeStyle(TypeStyle(size: size * 0.42, relativeTo: .body, weight: .semibold))
        // The circle already grows with Dynamic Type, so its letter only follows the circle.
        .dynamicTypeSize(.large)
        .foregroundStyle(.mutedForeground)
    } else {
      Image(systemName: "person.crop.circle.fill")
        .resizable()
        .symbolRenderingMode(.hierarchical)
        .foregroundStyle(.mutedForeground)
    }
  }

  private func getInitial(user: AccountUser) -> String {
    String(user.preferredName.prefix(1)).uppercased()
  }
}

#Preview {
  AccountAvatar(user: nil, size: 44)
}
