// Renders the Job Bot app icon: Lucide "bot" (ISC) in white on a blue gradient, 1024x1024, no alpha.
// swift make_bot_icon.swift <out.png>
import AppKit

let size: CGFloat = 1024
let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "AppIcon-1024.png"
let space = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CGContext(data: nil, width: Int(size), height: Int(size), bitsPerComponent: 8, bytesPerRow: 0,
                    space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!

// Background: top #3B82F6 to bottom #1D4ED8 (CG origin is bottom-left).
let top = CGColor(srgbRed: 0x3B / 255, green: 0x82 / 255, blue: 0xF6 / 255, alpha: 1)
let bottom = CGColor(srgbRed: 0x1D / 255, green: 0x4E / 255, blue: 0xD8 / 255, alpha: 1)
let gradient = CGGradient(colorsSpace: space, colors: [bottom, top] as CFArray, locations: [0, 1])!
ctx.drawLinearGradient(gradient, start: CGPoint(x: 0, y: 0), end: CGPoint(x: 0, y: size), options: [])

// Glyph spans x 2...22, y 4...20 of Lucide's 24-unit grid. Scale and centre it, flipping y.
let unit: CGFloat = 27
let glyphW: CGFloat = 20 * unit, glyphH: CGFloat = 16 * unit
let ox = (size - glyphW) / 2 - 2 * unit
let oy = (size - glyphH) / 2 - 4 * unit
func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + x * unit, y: size - (oy + y * unit)) }

ctx.setStrokeColor(CGColor(gray: 1, alpha: 1))
ctx.setLineWidth(2 * unit)
ctx.setLineCap(.round)
ctx.setLineJoin(.round)

func line(_ pts: [(CGFloat, CGFloat)]) {
  ctx.beginPath()
  ctx.move(to: p(pts[0].0, pts[0].1))
  for pt in pts.dropFirst() { ctx.addLine(to: p(pt.0, pt.1)) }
  ctx.strokePath()
}

line([(12, 8), (12, 4), (8, 4)])                       // antenna
let body = CGRect(x: ox + 4 * unit, y: size - (oy + 20 * unit), width: 16 * unit, height: 12 * unit)
ctx.addPath(CGPath(roundedRect: body, cornerWidth: 2 * unit, cornerHeight: 2 * unit, transform: nil))
ctx.strokePath()                                        // head
line([(2, 14), (4, 14)])                               // left ear
line([(20, 14), (22, 14)])                             // right ear
line([(15, 13), (15, 15)])                             // right eye
line([(9, 13), (9, 15)])                               // left eye

let image = ctx.makeImage()!
let rep = NSBitmapImageRep(cgImage: image)
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
print("wrote \(out)")
