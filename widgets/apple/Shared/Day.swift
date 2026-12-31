import Foundation

/// The answer of `GET /api/widget`.
struct Day: Decodable, Equatable, Sendable {
    enum Kind: String, Decodable, Sendable {
        case awaitingSummary = "awaiting_summary"
        case promptWaiting = "prompt_waiting"
        case kept
    }

    struct Weekday: Decodable, Equatable, Sendable {
        /// Sunday is 0.
        let weekdayIndex: Int
        let kept: Bool
        let isToday: Bool
    }

    let kind: Kind
    /// Today's question, or the title of today's memory once it is kept.
    let headline: String
    let year: Int
    /// Memories of this year.
    let jarCount: Int
    let weekRhythm: [Weekday]
}

/// What a widget has to show.
enum Reading: Equatable, Sendable {
    case day(Day)
    case unreachable
    case needsAddress
}

extension Day {
    /// Fictional day for the widget gallery and the images in the README.
    static func sample(
        _ language: Language,
        kind: Kind = .promptWaiting,
        headline: String? = nil,
        jarCount: Int = 142
    ) -> Day {
        let question = switch language {
        case .english: "Who made you laugh today?"
        case .german: "Wer hat dich heute zum Lachen gebracht?"
        }
        // Thursday, 17 June 2027. Saturday was left open.
        let week = [5, 6, 0, 1, 2, 3, 4].map { index in
            Weekday(weekdayIndex: index, kept: index != 6 && (index != 4 || kind == .kept), isToday: index == 4)
        }
        return Day(
            kind: kind,
            headline: headline ?? question,
            year: 2027,
            jarCount: jarCount,
            weekRhythm: week
        )
    }
}
