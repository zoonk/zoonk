import AVFoundation

/// Decode just the requested frames from the recorder's in-memory M4A. A late UI callback
/// must never let the next word play.
nonisolated enum SpokenWordClip {
  static func decode(_ data: Data, milliseconds: Range<Int>) -> AVAudioPCMBuffer? {
    guard milliseconds.lowerBound >= 0, milliseconds.upperBound <= 60_000,
      !milliseconds.isEmpty
    else { return nil }

    let bytes = data as NSData
    return withExtendedLifetime(bytes) {
      var file: AudioFileID?
      let status = AudioFileOpenWithCallbacks(
        Unmanaged.passUnretained(bytes).toOpaque(),
        { context, position, requested, destination, actual in
          let source = Unmanaged<NSData>.fromOpaque(context).takeUnretainedValue()
          guard position >= 0, position <= source.length else { return kAudioFilePositionError }
          let count = min(Int(requested), source.length - Int(position))
          source.getBytes(destination, range: NSRange(location: Int(position), length: count))
          actual.pointee = UInt32(count)
          return noErr
        }, nil,
        { context in Int64(Unmanaged<NSData>.fromOpaque(context).takeUnretainedValue().length) },
        nil, kAudioFileM4AType, &file)
      guard status == noErr, let file else { return nil }
      defer { AudioFileClose(file) }

      var reader: ExtAudioFileRef?
      guard ExtAudioFileWrapAudioFileID(file, false, &reader) == noErr, let reader else {
        return nil
      }
      defer { ExtAudioFileDispose(reader) }

      var source = AudioStreamBasicDescription()
      var size = UInt32(MemoryLayout.size(ofValue: source))
      guard
        ExtAudioFileGetProperty(reader, kExtAudioFileProperty_FileDataFormat, &size, &source)
          == noErr,
        let format = AVAudioFormat(standardFormatWithSampleRate: source.mSampleRate, channels: 1),
        ExtAudioFileSetProperty(
          reader, kExtAudioFileProperty_ClientDataFormat, size, format.streamDescription) == noErr
      else { return nil }

      let start = Int64(Double(milliseconds.lowerBound) * source.mSampleRate / 1000)
      let count = UInt32(Double(milliseconds.count) * source.mSampleRate / 1000)
      guard count > 0, let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: count),
        ExtAudioFileSeek(reader, start) == noErr
      else { return nil }
      var read = count
      buffer.frameLength = count
      guard ExtAudioFileRead(reader, &read, buffer.mutableAudioBufferList) == noErr, read > 0
      else { return nil }
      // A take's length is the clock's, which can run a little past the sound in its file.
      buffer.frameLength = read
      return buffer
    }
  }
}
