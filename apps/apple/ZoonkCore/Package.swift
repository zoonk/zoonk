// swift-tools-version: 6.2
import PackageDescription

let sharedSwiftSettings: [SwiftSetting] = [
  .enableUpcomingFeature("InferIsolatedConformances"),
  .enableUpcomingFeature("MemberImportVisibility"),
  .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
]

let package = Package(
  name: "ZoonkCore",
  platforms: [.iOS(.v26), .macOS(.v26)],
  products: [
    .library(name: "ZoonkWire", targets: ["ZoonkWire"]),
    .library(name: "ZoonkCore", targets: ["ZoonkCore"]),
  ],
  targets: [
    .target(
      name: "ZoonkWire",
      resources: [.copy("code-languages.json")],
      swiftSettings: sharedSwiftSettings
    ),
    .target(
      name: "ZoonkCore",
      dependencies: ["ZoonkWire"],
      swiftSettings: sharedSwiftSettings
    ),
    .testTarget(
      name: "ZoonkCoreTests",
      dependencies: ["ZoonkCore", "ZoonkWire"],
      swiftSettings: sharedSwiftSettings
    ),
  ]
)
