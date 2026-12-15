import Foundation

public enum BlobUpload {
  /// A delegation token's first segment is base64url JSON with `storeId`.
  public static func storeID(in delegationToken: String) -> String? {
    struct Payload: Decodable {
      let storeId: String
    }

    guard let segment = delegationToken.split(separator: ".").first else {
      return nil
    }

    var base64 = String(segment).replacing("-", with: "+").replacing("_", with: "/")
    base64 += String(repeating: "=", count: (4 - base64.count % 4) % 4)

    guard let data = Data(base64Encoded: base64),
      let storeID = try? JSONDecoder().decode(Payload.self, from: data).storeId
    else {
      return nil
    }

    return storeID.hasPrefix("store_") ? String(storeID.dropFirst("store_".count)) : storeID
  }
}
