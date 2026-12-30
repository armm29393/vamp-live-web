// draw <scene.metal> <folder> [<rays for a pixel>]     paints scene.png and scene-light.png on the graphics chip
// Two pictures of the same place: what little light there is beside a stage, and the light of the laptop's display alone. The
// website lays them over each other and gives the second the colour of the section that plays.
import CoreGraphics
import Foundation
import ImageIO
import Metal
import simd

let a = CommandLine.arguments, folder = URL(fileURLWithPath: a[2]), rays = a.count > 3 ? Int(a[3])! : 420
// The picture is 2160x960 units, where a unit is a pixel of a window of 1440x900. site.css knows where the display lies in it:
// at 864, 124 and 780 wide. Two dots to a unit are as many as a Mac's display has.
let wide = 2160, high = 960, dots = 2
let left: Float = 864, top: Float = 124, across: Float = 780

struct U {
    var eye = SIMD4<Float>(), r = SIMD4<Float>(), u = SIMD4<Float>(), f = SIMD4<Float>(), scr = SIMD4<Float>()
    var mid = SIMD2<Float>(), fpx: Float = 0, focus: Float = 0
    var aperture: Float = 0, scale: Float = 0, w: UInt32 = 0, h: UInt32 = 0
    var x0: UInt32 = 0, y0: UInt32 = 0, frame: UInt32 = 0, pass: UInt32 = 0
    var tilt: Float = 0, caseZ: Float = 0, pad0: Float = 0, pad1: Float = 0
}
// The camera looks straight at the display, 1.3 m away from it and tilted down like the lid is up, so that the display is an
// even rectangle and the app fits on it. mid is the point of the picture it looks at.
let mid = SIMD2<Float>(1240, 462), away: Float = 1.3, tilt = Float(8) * .pi / 180
let glass = SIMD2<Float>(0.302, 0.1888), unit = across / glass.x
let r = SIMD3<Float>(1, 0, 0), up = SIMD3<Float>(0, cos(tilt), -sin(tilt)), f = SIMD3<Float>(0, -sin(tilt), -cos(tilt))
let display = SIMD3<Float>(0, 0.0145, -0.1070) + up * (0.0118 + glass.y / 2) - f * 0.0006
let eye = display - f * away - r * ((left + across / 2 - mid.x) / unit) - up * ((mid.y - (top + glass.y * unit / 2)) / unit)
func four(_ v: SIMD3<Float>) -> SIMD4<Float> { SIMD4(v, 0) }
var u = U()
u.eye = four(eye); u.r = four(r); u.u = four(up); u.f = four(f); u.scr = four(display)
u.mid = mid; u.fpx = unit * away; u.focus = away; u.aperture = 0.0035; u.scale = 1 / Float(dots)
u.w = UInt32(wide * dots); u.h = UInt32(high * dots); u.tilt = tilt; u.caseZ = 0.145

let dev = MTLCreateSystemDefaultDevice()!, queue = dev.makeCommandQueue()!
let how = MTLCompileOptions(); how.mathMode = .fast
let pipe = try dev.makeComputePipelineState(function: dev.makeLibrary(source: String(contentsOfFile: a[1], encoding: .utf8), options: how).makeFunction(name: "render")!)
let w = Int(u.w), h = Int(u.h)

/// Light as it is, three numbers for each dot. pass 0 is the display alone, 1 everything else.
func light(_ pass: UInt32, _ rays: Int) -> [Float] {
    let sum = dev.makeBuffer(length: w * h * 16, options: .storageModeShared)!
    memset(sum.contents(), 0, w * h * 16)
    // one ray for each dot at a time, and in bands, so that the screen keeps being drawn meanwhile
    let band = max(16, min(h, 900_000 / w))
    for k in 0..<rays {
        for y in stride(from: 0, to: h, by: band) {
            let c = queue.makeCommandBuffer()!, e = c.makeComputeCommandEncoder()!
            var v = u; v.frame = UInt32(k); v.y0 = UInt32(y); v.pass = pass
            e.setComputePipelineState(pipe); e.setBuffer(sum, offset: y * w * 16, index: 0); e.setBytes(&v, length: MemoryLayout<U>.stride, index: 1)
            e.dispatchThreads(MTLSize(width: w, height: min(band, h - y), depth: 1), threadsPerThreadgroup: MTLSize(width: 32, height: 8, depth: 1))
            e.endEncoding(); c.commit(); c.waitUntilCompleted()
            if let err = c.error { fatalError("\(err)") }
        }
    }
    let p = sum.contents().bindMemory(to: SIMD4<Float>.self, capacity: w * h)
    return [Float](unsafeUninitializedCapacity: w * h * 3) { out, n in
        for i in 0..<w * h { for c in 0..<3 { out[i * 3 + c] = min(p[i][c] / p[i].w, 4) } }
        n = w * h * 3
    }
}
func step(_ a: Float, _ b: Float, _ x: Float) -> Float { let t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/// Where a wide window would show the edge of the picture, it is dark.
func fade(_ x: Float, _ y: Float) -> Float { step(0, 0.15, x) * (1 - step(0.82, 1, x)) * (1 - step(0.884, 0.93, y)) }
/// Light to a picture: gain is how bright, shoulder how soon the bright parts give in, gamma how deep the dark parts are.
func keep(_ raw: [Float], _ name: String, gain: Float, shoulder: Float, gamma: Float) {
    var px = [UInt8](repeating: 255, count: w * h * 4)
    px.withUnsafeMutableBufferPointer { p in let p = p.baseAddress!; DispatchQueue.concurrentPerform(iterations: h) { y in
        // a little grain, or the dark parts show steps
        var seed = UInt32(truncatingIfNeeded: y &* 7919 &+ 1)
        for x in 0..<w {
            seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5
            let grain = Float(seed >> 8) / 16777216 - 0.5, dim = gain * fade(Float(x) / Float(w), Float(y) / Float(h))
            for c in 0..<3 {
                var v = raw[(y * w + x) * 3 + c] * dim
                v = v / (1 + v * shoulder)
                p[(y * w + x) * 4 + c] = UInt8(min(255, max(0, pow(v <= 0.0031308 ? 12.92 * v : 1.055 * pow(v, 1 / 2.4) - 0.055, gamma) * 255 + grain + 0.5)))
            }
        }
    } }
    let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    let to = CGImageDestinationCreateWithURL(folder.appendingPathComponent(name) as CFURL, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(to, ctx.makeImage()!, nil)
    guard CGImageDestinationFinalize(to) else { fatalError("can't write \(name)") }
}
keep(light(1, rays * 3 / 4), "scene.png", gain: 0.5, shoulder: 0.5, gamma: 1)
keep(light(0, rays), "scene-light.png", gain: 1.7, shoulder: 1.1, gamma: 1.14)
