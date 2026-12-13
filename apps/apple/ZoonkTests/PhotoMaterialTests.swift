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

    let prepared = try MaterialPhoto.prepare(photo, named: "IMG_0001.jpg")
    let sent = try XCTUnwrap(UIImage(contentsOfFile: prepared.file.path))

    XCTAssertEqual(prepared.file.lastPathComponent, "IMG_0001.jpg")
    XCTAssertEqual(sent.size.width * sent.scale, MaterialPhoto.longSide)
    XCTAssertEqual(sent.size.height * sent.scale, 1536)
    XCTAssertNotNil(prepared.thumbnail)
  }
}
