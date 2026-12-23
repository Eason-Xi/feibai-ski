// 用系统自带的播放组件打开成片，从头到尾解码一遍。swift avf.swift 视频
import AVFoundation
let a = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[1])); let sem = DispatchSemaphore(value: 0)
Task { do {
  let (play, dur, tr) = try await a.load(.isPlayable, .duration, .tracks); print("可播放", play, "时长", dur.seconds)
  for t in tr { let (r, tl) = try await t.load(.nominalFrameRate, .timeRange); print(t.mediaType.rawValue, "帧率", r, "时长", tl.duration.seconds) }
  let v = tr.first { $0.mediaType == .video }!, au = tr.first { $0.mediaType == .audio }!, rd = try AVAssetReader(asset: a); let vo = AVAssetReaderTrackOutput(track: v, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange]), ao = AVAssetReaderTrackOutput(track: au, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM]); rd.add(vo); rd.add(ao); rd.startReading(); var n = 0, s = 0, vd = false, ad = false, info = ""
  while !(vd && ad) { if !vd { if let b = vo.copyNextSampleBuffer() { if n == 0, let p = CMSampleBufferGetImageBuffer(b) { info = "\(CVPixelBufferGetWidth(p))x\(CVPixelBufferGetHeight(p)) 矩阵 \(CVBufferCopyAttachment(p, kCVImageBufferYCbCrMatrixKey, nil) as Any)" }; n += 1 } else { vd = true } }; if !ad { if let b = ao.copyNextSampleBuffer() { s += CMSampleBufferGetNumSamples(b) } else { ad = true } } }
  print("解码出", n, "帧", info, "音频", s, "个采样，状态", rd.status == .completed ? "完成" : "失败 \(String(describing: rd.error))") } catch { print("打不开", error) }; sem.signal() }
sem.wait()
