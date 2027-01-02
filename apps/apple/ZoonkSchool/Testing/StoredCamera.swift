#if DEBUG
  import SwiftUI

  /// The picture a test holds in front of the camera, which a simulator doesn't have.
  /// `ZOONK_STORED_CAMERA` holds it in Base64.
  struct StoredCamera {
    let shown: UIImage
    let gray: GrayImage

    static let picture: StoredCamera? = debugLaunchValue("ZOONK_STORED_CAMERA").flatMap { value in
      guard let data = Data(base64Encoded: value), let image = UIImage(data: data),
        let drawn = image.cgImage, let gray = GrayImage(drawn)
      else {
        fatalError("ZOONK_STORED_CAMERA isn't a picture")
      }

      return StoredCamera(shown: image, gray: gray)
    }
  }
#endif
