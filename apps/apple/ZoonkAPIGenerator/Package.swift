// swift-tools-version: 6.2
import PackageDescription

let package = Package(
  name: "ZoonkAPIGenerator",
  platforms: [.macOS(.v15)],
  dependencies: [
    .package(url: "https://github.com/apple/swift-openapi-generator", exact: "1.14.4")
  ],
  targets: [
    .executableTarget(
      name: "GenerateSplitSources",
      swiftSettings: [.treatAllWarnings(as: .error)]
    )
  ]
)
