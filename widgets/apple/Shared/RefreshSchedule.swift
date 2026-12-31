import Foundation

enum RefreshSchedule {
    /// iOS allows a widget about 40 to 70 reloads a day. A new day shows up right after midnight.
    static func next(after now: Date, isReachable: Bool, calendar: Calendar = .current) -> Date {
        let regular = now.addingTimeInterval(isReachable ? 30 * 60 : 15 * 60)
        guard let tomorrow = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now)) else { return regular }
        return min(regular, tomorrow.addingTimeInterval(60))
    }
}
