import Foundation

/// The heap of `web/jar.mjs`, so a memory lies in the same place in the widget and in the app.
struct SlipPlace: Sendable {
    let x: Double
    let y: Double
    let degrees: Double
    let scale: Double
    let opensLeft: Bool

    /// From the 61st memory on, a new slip takes the place of the oldest.
    static let all: [SlipPlace] = pile(60)

    private static func pile(_ count: Int) -> [SlipPlace] {
        let floor = 391.0, left = 60.0, right = 300.0, step = 4.0
        var random = SeededRandom(state: 20)
        var heights = [Double](repeating: 0, count: Int((right - left) / step))

        func level(at x: Double) -> Double {
            let middle = Int(((x - left) / step + 0.5).rounded(.down))
            let under = heights[max(0, middle - 5)..<min(heights.count, middle + 6)]
            return under.reduce(0, +) / Double(under.count)
        }

        return (0..<count).map { _ in
            let spots = (0..<7).map { _ in left + 26 + random.next() * (right - left - 52) }
            let x = spots.dropFirst().reduce(spots[0]) { level(at: $1) < level(at: $0) ? $1 : $0 }
            let height = level(at: x)
            let cornerLift = max(0, abs(x - 180) - 74) * 0.32
            let slope = atan2(level(at: x - 20) - level(at: x + 20), 40) * 180 / .pi
            for index in heights.indices {
                let distance = abs(left + Double(index) * step - x)
                guard distance < 34 else { continue }
                heights[index] = max(heights[index], height + 19 * (1 - pow(distance / 34, 2) * 0.7))
            }
            return SlipPlace(
                x: x,
                y: floor - 13 - cornerLift - height * 1.02,
                degrees: slope * 0.6 + (random.next() - 0.5) * 44,
                scale: 0.92 + random.next() * 0.16,
                opensLeft: random.next() < 0.5
            )
        }
    }
}

/// `seededRandom` of `web/jar.mjs`, which is Mulberry32.
private struct SeededRandom {
    var state: UInt32

    mutating func next() -> Double {
        state &+= 0x6D2B_79F5
        var mixed = (state ^ state >> 15) &* (1 | state)
        mixed = (mixed &+ (mixed ^ mixed >> 7) &* (61 | mixed)) ^ mixed
        return Double(mixed ^ mixed >> 14) / 4_294_967_296
    }
}
