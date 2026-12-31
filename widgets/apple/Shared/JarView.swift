import SwiftUI

/// The glass jar of the web app with one folded slip per memory, simplified for small sizes.
struct JarView: View {
    static let aspectRatio = frame.width / frame.height

    let count: Int
    let finish: Finish

    /// The jar without the empty margin of the web drawing, which is 360 by 440.
    private static let frame = CGRect(x: 38, y: 27, width: 284, height: 394)

    var body: some View {
        Canvas { context, size in
            let scale = size.width / Self.frame.width
            context.scaleBy(x: scale, y: scale)
            context.translateBy(x: -Self.frame.minX, y: -Self.frame.minY)
            // Hairlines of the web drawing would vanish here.
            let pen = JarPen(finish: finish, hairline: max(1.3, 0.8 / scale), isTiny: scale < 0.2)
            pen.drawBack(in: &context)
            pen.drawSlips(min(count, SlipPlace.all.count), in: context)
            pen.drawCork(in: &context)
            pen.drawGlass(in: &context)
        }
        .aspectRatio(Self.aspectRatio, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

private struct JarPen {
    let finish: Finish
    let hairline: CGFloat
    /// Sixty slips turn into confetti here, so every third one stands for its neighbors.
    let isTiny: Bool

    private var onPaper: Bool { finish == .paper }

    // MARK: Layers

    func drawBack(in context: inout GraphicsContext) {
        guard onPaper else { return }
        let ground = CGRect(x: 40, y: 397, width: 280, height: 24)
        context.drawLayer { layer in
            layer.translateBy(x: ground.midX, y: ground.midY)
            layer.scaleBy(x: 1, y: ground.height / ground.width)
            let radius = ground.width / 2
            layer.fill(
                Path(ellipseIn: CGRect(x: -radius, y: -radius, width: 2 * radius, height: 2 * radius)),
                with: .radialGradient(
                    Gradient(colors: [Color(hex: 0x4B3D26, opacity: 0.42), Color(hex: 0x4B3D26, opacity: 0)]),
                    center: .zero, startRadius: 0, endRadius: radius
                )
            )
        }
        context.fill(Self.outline, with: vertical(100, [
            (0, .white.opacity(0.6)), (0.6, Color(hex: 0xF7F8F4, opacity: 0.4)), (1, Color(hex: 0xDFE5DD, opacity: 0.7)),
        ]))
    }

    func drawSlips(_ count: Int, in context: GraphicsContext) {
        var inside = context
        inside.clip(to: Self.interior)
        for index in stride(from: 0, to: count, by: isTiny ? 3 : 1) {
            let place = SlipPlace.all[index]
            let scale = place.scale * (isTiny ? 1.7 : 1)
            var slip = inside
            slip.translateBy(x: place.x, y: place.y)
            slip.rotate(by: .degrees(place.degrees))
            slip.scaleBy(x: scale, y: scale)
            draw(SlipPaper.all[index % SlipPaper.all.count], opensLeft: place.opensLeft, in: slip)
        }
    }

    private func draw(_ paper: SlipPaper, opensLeft: Bool, in slip: GraphicsContext) {
        let face = Path(roundedRect: CGRect(x: -29, y: -15.5, width: 58, height: 31), cornerRadius: 2)
        guard onPaper else {
            // Each slip clears its own place first, or the heap would melt into one bright shape.
            var eraser = slip
            eraser.blendMode = .destinationOut
            eraser.fill(face, with: .color(.black))
            slip.fill(face, with: .color(.primary.opacity(paper.weight)))
            slip.stroke(face, with: .color(.primary.opacity(0.85)), lineWidth: hairline)
            return
        }
        let peek = opensLeft ? -3.5 : 3.5
        slip.fill(face.offsetBy(dx: 1.5, dy: 3.5), with: .color(Color(hex: 0x3B3322, opacity: 0.13)))
        slip.fill(polygon([(-29, -14.5), (-29 + peek, 19.5), (29 + peek, 19.5), (29, -14.5)]), with: .color(paper.edge))
        slip.fill(face, with: .color(paper.face))
        slip.stroke(face, with: .color(paper.edge.opacity(0.75)), lineWidth: hairline * 0.7)
    }

    func drawCork(in context: inout GraphicsContext) {
        let stopper = Self.stopper, cap = Self.cap
        let top = Path(ellipseIn: CGRect(x: 88, y: 29, width: 184, height: 22))
        guard onPaper else {
            context.fill(cap, with: .color(.primary.opacity(0.55)))
            context.fill(top, with: .color(.primary.opacity(0.45)))
            return
        }
        let cork = GraphicsContext.Shading.linearGradient(
            Gradient(stops: [
                .init(color: Color(hex: 0xA5855C), location: 0), .init(color: Color(hex: 0xCFB088), location: 0.2),
                .init(color: Color(hex: 0xDCC19C), location: 0.42), .init(color: Color(hex: 0xC3A27A), location: 0.75),
                .init(color: Color(hex: 0x977650), location: 1),
            ]),
            startPoint: CGPoint(x: 88, y: 0), endPoint: CGPoint(x: 272, y: 0)
        )
        context.fill(stopper, with: cork)
        context.fill(cap, with: cork)
        context.fill(top, with: .linearGradient(
            Gradient(colors: [Color(hex: 0xECD8BA), Color(hex: 0xD3B48C)]),
            startPoint: CGPoint(x: 88, y: 29), endPoint: CGPoint(x: 272, y: 51)
        ))
    }

    func drawGlass(in context: inout GraphicsContext) {
        guard onPaper else {
            context.stroke(Self.outline, with: .color(.primary.opacity(0.9)), lineWidth: hairline * 1.3)
            context.stroke(Self.rim, with: .color(.primary.opacity(0.9)), lineWidth: hairline * 1.3)
            return
        }
        let sage = Color(hex: 0x2D5A4A)
        context.fill(Self.outline, with: .linearGradient(
            Gradient(stops: [
                .init(color: sage.opacity(0.34), location: 0), .init(color: .white.opacity(0.2), location: 0.1),
                .init(color: .white.opacity(0), location: 0.22), .init(color: .white.opacity(0), location: 0.78),
                .init(color: .white.opacity(0.36), location: 0.95), .init(color: sage.opacity(0.36), location: 1),
            ]),
            startPoint: CGPoint(x: 46, y: 0), endPoint: CGPoint(x: 314, y: 0)
        ))
        context.fill(Self.outline, with: vertical(100, [
            (0, .white.opacity(0.28)), (0.3, .white.opacity(0.05)), (0.82, .white.opacity(0)),
            (0.94, .white.opacity(0.3)), (1, Color(hex: 0x7F9C8E, opacity: 0.42)),
        ]))
        context.stroke(Self.outline, with: .color(Color(hex: 0x5B7C6D, opacity: 0.7)), lineWidth: hairline)
        context.fill(Self.shine, with: vertical(146, [
            (0, .white.opacity(0.9)), (0.5, .white.opacity(0.5)), (1, .white.opacity(0.05)),
        ]))
        context.stroke(
            polygon([(290, 186), (289, 336)]), with: .color(.white.opacity(0.75)),
            style: StrokeStyle(lineWidth: 4, lineCap: .round)
        )
        context.fill(Self.rim, with: .linearGradient(
            Gradient(stops: [
                .init(color: Color(hex: 0x6D8B7D, opacity: 0.62), location: 0), .init(color: .white.opacity(0.85), location: 0.12),
                .init(color: Color(hex: 0xEEF2EC, opacity: 0.5), location: 0.4),
                .init(color: Color(hex: 0xD4DED6, opacity: 0.55), location: 0.72),
                .init(color: .white.opacity(0.85), location: 0.9), .init(color: Color(hex: 0x6D8B7D, opacity: 0.62), location: 1),
            ]),
            startPoint: CGPoint(x: 76, y: 0), endPoint: CGPoint(x: 284, y: 0)
        ))
        context.stroke(Self.rim, with: .color(Color(hex: 0x5B7C6D, opacity: 0.7)), lineWidth: hairline)
    }

    /// From `top` down to the bottom of the jar.
    private func vertical(_ top: CGFloat, _ stops: [(CGFloat, Color)]) -> GraphicsContext.Shading {
        .linearGradient(
            Gradient(stops: stops.map { .init(color: $0.1, location: $0.0) }),
            startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: 414)
        )
    }

    private func polygon(_ points: [(CGFloat, CGFloat)]) -> Path {
        Path { $0.addLines(points.map { CGPoint(x: $0.0, y: $0.1) }) }
    }

    // MARK: Outlines, in the coordinates of the web drawing

    private static let outline = Path { path in
        path.move(to: CGPoint(x: 84, y: 100))
        path.curve(84, 122, 46, 128, 46, 170)
        path.line(46, 354)
        path.curve(46, 392, 70, 408, 106, 410)
        path.addQuadCurve(to: CGPoint(x: 254, y: 410), control: CGPoint(x: 180, y: 418))
        path.curve(290, 408, 314, 392, 314, 354)
        path.line(314, 170)
        path.curve(314, 128, 276, 122, 276, 100)
        path.closeSubpath()
    }

    private static let interior = Path { path in
        path.move(to: CGPoint(x: 92, y: 100))
        path.curve(92, 126, 57, 130, 57, 172)
        path.line(57, 350)
        path.curve(57, 384, 76, 398, 108, 400)
        path.addQuadCurve(to: CGPoint(x: 252, y: 400), control: CGPoint(x: 180, y: 408))
        path.curve(284, 398, 303, 384, 303, 350)
        path.line(303, 172)
        path.curve(303, 130, 268, 126, 268, 100)
        path.closeSubpath()
    }

    private static let shine = Path { path in
        path.move(to: CGPoint(x: 72, y: 184))
        path.curve(72, 160, 82, 152, 92, 146)
        path.line(104, 146)
        path.curve(92, 156, 89, 168, 89, 188)
        path.line(89, 330)
        path.curve(89, 342, 86, 350, 80, 352)
        path.curve(74, 348, 72, 340, 72, 330)
        path.closeSubpath()
    }

    private static let rim = Path { path in
        path.move(to: CGPoint(x: 76, y: 88))
        path.curve(76, 76, 80, 76, 84, 79)
        path.addQuadCurve(to: CGPoint(x: 276, y: 79), control: CGPoint(x: 180, y: 97))
        path.curve(280, 76, 284, 76, 284, 88)
        path.curve(284, 99, 280, 101, 276, 103)
        path.addQuadCurve(to: CGPoint(x: 84, y: 103), control: CGPoint(x: 180, y: 121))
        path.curve(80, 101, 76, 99, 76, 88)
        path.closeSubpath()
    }

    private static let stopper = Path { path in
        path.move(to: CGPoint(x: 95, y: 58))
        path.line(101, 116)
        path.addQuadCurve(to: CGPoint(x: 259, y: 116), control: CGPoint(x: 180, y: 127))
        path.line(265, 58)
        path.closeSubpath()
    }

    private static let cap = Path { path in
        path.move(to: CGPoint(x: 88, y: 40))
        path.line(90, 74)
        path.addQuadCurve(to: CGPoint(x: 270, y: 74), control: CGPoint(x: 180, y: 88))
        path.line(272, 40)
        path.closeSubpath()
    }
}

/// The papers of the five tones. The widget doesn't learn the tones, so the mix is decoration.
private struct SlipPaper {
    let face: Color
    let edge: Color
    /// How bright the slip is where the system replaces all colors.
    let weight: Double

    static let all = [
        SlipPaper(face: Color(hex: 0xE4EAE3), edge: Color(hex: 0x9FB5A6), weight: 0.3),
        SlipPaper(face: Color(hex: 0xEFE6D8), edge: Color(hex: 0xCBA878), weight: 0.14),
        SlipPaper(face: Color(hex: 0xDDE8D7), edge: Color(hex: 0x93B182), weight: 0.4),
        SlipPaper(face: Color(hex: 0xECEEFB), edge: Color(hex: 0xA3AADD), weight: 0.2),
        SlipPaper(face: Color(hex: 0xF7F4EE), edge: Color(hex: 0xC9BDA4), weight: 0.48),
    ]
}

private extension Path {
    mutating func line(_ x: CGFloat, _ y: CGFloat) {
        addLine(to: CGPoint(x: x, y: y))
    }

    /// The argument order of an SVG `C` command.
    mutating func curve(_ x1: CGFloat, _ y1: CGFloat, _ x2: CGFloat, _ y2: CGFloat, _ x: CGFloat, _ y: CGFloat) {
        addCurve(to: CGPoint(x: x, y: y), control1: CGPoint(x: x1, y: y1), control2: CGPoint(x: x2, y: y2))
    }
}
