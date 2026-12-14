import Foundation

/// swift-openapi-generator writes its code into three very large files, and the compiler holds a
/// whole file in memory. Spreading their declarations over smaller files, by name, keeps a build
/// within CI's memory and a contract change from recompiling all of them.
@main
struct GenerateSplitSources {
  private static let generatedFiles = [
    "Client.swift",
    "Types.swift",
    "Types+Components.swift",
    "Types+Components+Headers.swift",
    "Types+Components+Parameters.swift",
    "Types+Components+RequestBodies.swift",
    "Types+Components+Responses.swift",
    "Types+Components+Schemas.swift",
    "Types+Operations.swift",
  ]

  private static let shardCounts = [
    "Client": 32,
    "Types+Components+Schemas": 96,
    "Types+Operations": 64,
  ]

  static func main() {
    do {
      try generate(arguments: Array(CommandLine.arguments.dropFirst()))
    } catch {
      FileHandle.standardError.write(Data("error: \(error)\n".utf8))
      exit(1)
    }
  }

  private static func generate(arguments: [String]) throws {
    guard arguments.count == 4 else {
      throw Failure("usage: <generator> <document> <configuration> <output directory>")
    }

    let generator = URL(fileURLWithPath: arguments[0])
    let document = arguments[1]
    let configuration = arguments[2]
    let outputDirectory = URL(fileURLWithPath: arguments[3], isDirectory: true)
    let unsplit = FileManager.default.temporaryDirectory
      .appendingPathComponent("zoonk-openapi-unsplit-\(UUID().uuidString)", isDirectory: true)

    defer { try? FileManager.default.removeItem(at: unsplit) }

    try run(
      generator,
      [
        "generate", document, "--config", configuration, "--output-directory", unsplit.path,
      ])

    for fileName in generatedFiles {
      let generated = try String(
        contentsOf: unsplit.appendingPathComponent(fileName), encoding: .utf8)
      let output = outputDirectory.appendingPathComponent(fileName)

      guard let namespace = Namespace.all.first(where: { $0.file == fileName }) else {
        try write(generated, to: output)
        continue
      }

      let baseName = String(fileName.dropLast(".swift".count))
      let count = shardCounts[baseName] ?? 0
      let shards = (0..<count).map {
        outputDirectory.appendingPathComponent("\(baseName)+\($0).swift")
      }
      let split = try namespace.split(generated, into: shards.count)
      try write(split.kept, to: output)

      for (shard, contents) in zip(shards, split.shards) {
        try write(contents, to: shard)
      }
    }
  }

  private static func run(_ executable: URL, _ arguments: [String]) throws {
    let process = Process()
    process.executableURL = executable
    process.arguments = arguments
    try process.run()
    process.waitUntilExit()

    guard process.terminationStatus == 0 else {
      throw Failure("\(executable.lastPathComponent) exited with \(process.terminationStatus)")
    }
  }

  /// A file whose contents didn't change keeps its date, so the compiler skips it.
  private static func write(_ contents: String, to url: URL) throws {
    let data = Data(contents.utf8)

    if (try? Data(contentsOf: url)) != data {
      try FileManager.default.createDirectory(
        at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      try data.write(to: url)
    }
  }
}

struct Failure: Error, CustomStringConvertible {
  let description: String

  init(_ description: String) {
    self.description = description
  }
}
