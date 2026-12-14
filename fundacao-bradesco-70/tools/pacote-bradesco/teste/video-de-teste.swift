// Gera teste/teste.mp4 (só para os nossos testes; não vai no pacote): 10 s, 1280×720, H.264 + AAC, com o índice no início (faststart). swift video-de-teste.swift saida.mp4
import AVFoundation
import AppKit
let out = URL(fileURLWithPath: CommandLine.arguments[1]); try? FileManager.default.removeItem(at: out)
let W = 1280, H = 720, FPS: Int32 = 24, SEG = 10
let w = try AVAssetWriter(outputURL: out, fileType: .mp4); w.shouldOptimizeForNetworkUse = true
let vi = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: W, AVVideoHeightKey: H, AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 800_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel]])
let ad = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: vi, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: W, kCVPixelBufferHeightKey as String: H])
let ai = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 64000])
w.add(vi); w.add(ai); w.startWriting(); w.startSession(atSourceTime: .zero)
func cor(_ h: Int) -> NSColor { NSColor(srgbRed: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1) }
let g = DispatchGroup(); g.enter(); g.enter()
var n = 0
vi.requestMediaDataWhenReady(on: DispatchQueue(label: "v")) {
  while vi.isReadyForMoreMediaData {
    if n >= Int(FPS) * SEG { vi.markAsFinished(); g.leave(); return }
    var pb: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool!, &pb); CVPixelBufferLockBaseAddress(pb!, [])
    let c = CGContext(data: CVPixelBufferGetBaseAddress(pb!), width: W, height: H, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(pb!), space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
    NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: false)
    cor(0x613CAD).setFill(); NSRect(x: 0, y: 0, width: W, height: H).fill()
    let t = Double(n) / Double(FPS)
    for (i, h) in [0xF5D775, 0xAB3438, 0x4E9DBE, 0xE6AC5A, 0xFDEED9].enumerated() {
      cor(h).setFill(); let x = 240 + Double(i) * 190, y = 200 + sin(t * 2 + Double(i)) * 46; NSBezierPath(ovalIn: NSRect(x: x, y: y, width: 44, height: 44)).fill()
    }
    let p = NSMutableParagraphStyle(); p.alignment = .center
    ("Vídeo de teste" as NSString).draw(in: NSRect(x: 0, y: 400, width: W, height: 100), withAttributes: [.font: NSFont.systemFont(ofSize: 76, weight: .heavy), .foregroundColor: NSColor.white, .paragraphStyle: p])
    ("\(min(SEG, Int(t) + 1)) de \(SEG)" as NSString).draw(in: NSRect(x: 0, y: 330, width: W, height: 50), withAttributes: [.font: NSFont.monospacedDigitSystemFont(ofSize: 34, weight: .semibold), .foregroundColor: cor(0xF5D775), .paragraphStyle: p])
    NSGraphicsContext.restoreGraphicsState(); CVPixelBufferUnlockBaseAddress(pb!, [])
    ad.append(pb!, withPresentationTime: CMTime(value: CMTimeValue(n), timescale: FPS)); n += 1
  }
}
let fmt = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 48000, channels: 1, interleaved: true)!
var s = 0
ai.requestMediaDataWhenReady(on: DispatchQueue(label: "a")) {
  while ai.isReadyForMoreMediaData {
    if s >= 48000 * SEG { ai.markAsFinished(); g.leave(); return }
    let q = 4800; var d = [Int16](repeating: 0, count: q)
    for k in 0..<q { let t = Double(s + k) / 48000, f = t - floor(t); d[k] = Int16(sin(2 * .pi * 660 * t) * exp(-f * 7) * 5000) } // um toque suave por segundo
    var bb: CMBlockBuffer?; CMBlockBufferCreateWithMemoryBlock(allocator: nil, memoryBlock: nil, blockLength: q * 2, blockAllocator: nil, customBlockSource: nil, offsetToData: 0, dataLength: q * 2, flags: 0, blockBufferOut: &bb)
    CMBlockBufferReplaceDataBytes(with: d, blockBuffer: bb!, offsetIntoDestination: 0, dataLength: q * 2)
    var sb: CMSampleBuffer?; CMAudioSampleBufferCreateReadyWithPacketDescriptions(allocator: nil, dataBuffer: bb!, formatDescription: fmt.formatDescription, sampleCount: q, presentationTimeStamp: CMTime(value: CMTimeValue(s), timescale: 48000), packetDescriptions: nil, sampleBufferOut: &sb)
    ai.append(sb!); s += q
  }
}
g.wait(); let f = DispatchSemaphore(value: 0); w.finishWriting { f.signal() }; f.wait()
print(w.status == .completed ? "ok" : "erro \(String(describing: w.error))")
