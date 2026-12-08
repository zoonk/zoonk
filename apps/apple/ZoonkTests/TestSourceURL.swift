import Foundation

/// Resolves `#filePath` back to this checkout when compilation caching remaps source prefixes.
func testSourceURL(_ filePath: StaticString = #filePath) -> URL {
  let raw = "\(filePath)"
  let prefixes = ["/^src/", "/^apple/"]

  if let prefix = prefixes.first(where: { raw.hasPrefix($0) }),
    let appleDirectory = Bundle.main.object(forInfoDictionaryKey: "ZoonkAppleDirectory") as? String,
    !appleDirectory.isEmpty
  {
    return URL(fileURLWithPath: appleDirectory).appending(path: String(raw.dropFirst(prefix.count)))
  }

  return URL(fileURLWithPath: raw)
}
