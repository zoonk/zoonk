import UIKit
import XCTest

@testable import Zoonk

final class PhotoMaterialTests: XCTestCase {
  func testAPhotoIsShrunkOnTheDeviceToItsLongSide() throws {
    let photo = UIGraphicsImageRenderer(
      size: CGSize(width: 4032, height: 3024), format: .init(for: .init(displayScale: 1))
    ).image { context in
      UIColor.white.setFill()
      context.fill(CGRect(x: 0, y: 0, width: 4032, height: 3024))
    }

    let file = try PhotoMaterial.prepare(photo, named: "IMG_0001.HEIC")
    let sent = try XCTUnwrap(UIImage(contentsOfFile: file.path))

    XCTAssertEqual(file.lastPathComponent, "IMG_0001.jpg")
    XCTAssertEqual(sent.size.width * sent.scale, PhotoMaterial.longSide)
    XCTAssertEqual(sent.size.height * sent.scale, 1536)
  }
}
