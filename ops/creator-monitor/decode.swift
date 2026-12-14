import Foundation
import CoreImage

guard let detector = CIDetector(ofType: CIDetectorTypeQRCode,
  context: CIContext(options: [.useSoftwareRenderer: true]),
  options: [CIDetectorAccuracy: CIDetectorAccuracyHigh]) else { exit(2) }

let results = CommandLine.arguments.dropFirst().map { path -> [String] in
  guard let image = CIImage(contentsOf: URL(fileURLWithPath: path)) else { return [] }
  return detector.features(in: image).map { ($0 as? CIQRCodeFeature)?.messageString ?? "" }
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: results))
