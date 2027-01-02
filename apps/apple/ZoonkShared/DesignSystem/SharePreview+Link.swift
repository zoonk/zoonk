import SwiftUI

extension SharePreview where Image == SwiftUI.Image, Icon == Never {
  /// A shared link's name beside the app's icon. Without a picture, the share sheet draws a blank
  /// placeholder; without a preview, it shows only "zoonk.com" until the page answers.
  init(link title: String) {
    self.init(
      title, image: SwiftUI.Image(uiImage: UIImage(named: "AppIcon60x60") ?? UIImage()))
  }
}
