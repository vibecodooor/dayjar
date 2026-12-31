import Foundation

/// The language of a widget. People choose it per widget, so these texts can't follow the device.
enum Language: String, Sendable {
    case english = "en"
    case german = "de"

    static var device: Language {
        Locale.current.language.languageCode == .german ? .german : .english
    }

    /// One letter per day, Sunday first.
    private var weekdayLetters: [String] {
        switch self {
        case .english: ["S", "M", "T", "W", "T", "F", "S"]
        case .german: ["S", "M", "D", "M", "D", "F", "S"]
        }
    }

    func letter(for day: Day.Weekday) -> String {
        weekdayLetters.indices.contains(day.weekdayIndex) ? weekdayLetters[day.weekdayIndex] : ""
    }

    func memories(_ count: Int) -> String {
        switch self {
        case .english: count == 1 ? "1 memory" : "\(count) memories"
        case .german: count == 1 ? "1 Erinnerung" : "\(count) Erinnerungen"
        }
    }

    func memories(_ count: Int, in year: Int) -> String {
        switch self {
        case .english: "\(memories(count)) in \(year)"
        case .german: "\(memories(count)) \(year)"
        }
    }

    func keptThisWeek(_ count: Int) -> String {
        switch self {
        case .english: "Kept on \(count) of the last 7 days"
        case .german: "An \(count) der letzten 7 Tage bewahrt"
        }
    }

    var keptToday: String {
        switch self {
        case .english: "Kept today"
        case .german: "Heute bewahrt"
        }
    }

    var unreachable: String {
        switch self {
        case .english: "Dayjar is not reachable."
        case .german: "Dayjar ist nicht erreichbar."
        }
    }

    var needsAddress: String {
        switch self {
        case .english: "Edit this widget to add the address of your Dayjar."
        case .german: "Bearbeite das Widget und trage deine Dayjar-Adresse ein."
        }
    }
}
