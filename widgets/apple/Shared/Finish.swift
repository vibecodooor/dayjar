import SwiftUI

/// The colors of DESIGN.md on paper. Where the system removes the paper, as in
/// tinted widgets and StandBy, only the system's own foreground stays readable.
enum Finish {
    case paper
    case plain

    static let ground = Color(hex: 0xF2EFEA)

    var ink: Color { self == .paper ? Color(hex: 0x152B2D) : .primary }
    var muted: Color { self == .paper ? Color(hex: 0x5F6666) : .primary.opacity(0.7) }
    var accent: Color { self == .paper ? Color(hex: 0x2D5A4A) : .primary }
    var openDay: Color { self == .paper ? Color(hex: 0x8B8A80) : .primary.opacity(0.5) }
}

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(
            .sRGB,
            red: Double(hex >> 16 & 0xFF) / 255,
            green: Double(hex >> 8 & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }
}

extension Font {
    static func display(_ size: CGFloat) -> Font { .custom("Optima-Regular", fixedSize: size) }
}
