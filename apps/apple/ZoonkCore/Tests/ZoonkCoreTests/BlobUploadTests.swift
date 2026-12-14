import XCTest

@testable import ZoonkCore

final class BlobUploadTests: XCTestCase {
  func testReadsTheStoreAPresignedUploadIsForFromItsDelegationToken() {
    let payload = Data(#"{"storeId":"store_AbC123","exp":1}"#.utf8).base64EncodedString()
      .replacing("+", with: "-").replacing("/", with: "_").replacing("=", with: "")

    XCTAssertEqual(BlobUpload.storeID(in: "\(payload).signature"), "AbC123")
  }
}
