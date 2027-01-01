import SwiftUI

struct AccountToolbarButton: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session

  let action: () -> Void

  /// The plain icon until the summary says it's an account, as main's `LearnerAvatar`: a guest has no
  /// name of their own (auth calls them "Anonymous").
  private var named: AccountUser? {
    learner.summary.value?.identity.isAnonymous == false ? session.account?.user : nil
  }

  var body: some View {
    // The bar draws a label's title in place of an icon that isn't an image, so the avatar is the
    // button's label and its name is spoken.
    Button(action: action) {
      AccountAvatar(user: named, size: 28)
    }
    .accessibilityLabel(
      Text("Account", tableName: "Account", comment: "Accessibility label for the account button"))
  }
}

struct AccountAvatar: View {
  private let initials: String?
  private let imageURL: URL?
  let size: CGFloat

  init(user: AccountUser?, size: CGFloat) {
    initials = user.map { Self.initials(of: $0.preferredName) }
    imageURL = user?.image.flatMap(URL.init(string:))
    self.size = size
  }

  init(name: String, image: String?, size: CGFloat) {
    let initials = Self.initials(of: name)
    self.initials = initials.isEmpty ? nil : initials
    imageURL = image.flatMap(URL.init(string:))
    self.size = size
  }

  /// "Ana Maria Souza" is "AS", as on the web.
  private static func initials(of name: String) -> String {
    let words = name.split(whereSeparator: \.isWhitespace)
    let ends = [words.first, words.count > 1 ? words.last : nil]
    return ends.compactMap { $0?.first.map(String.init) }.joined().uppercased()
  }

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

  @ViewBuilder
  private var fallback: some View {
    if let initials {
      Text(verbatim: initials)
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
}

#Preview {
  AccountAvatar(user: nil, size: 44)
}
