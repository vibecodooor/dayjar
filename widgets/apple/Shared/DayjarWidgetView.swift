import SwiftUI

/// Everything inside the margins of a widget.
struct DayjarWidgetView: View {
    enum Size { case small, medium }

    let reading: Reading
    let language: Language
    let size: Size
    let finish: Finish

    var body: some View {
        content
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .environment(\.locale, Locale(identifier: language.rawValue))
            .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var content: some View {
        switch (reading, size) {
        case (.day(let day), .small): small(day)
        case (.day(let day), .medium): medium(day)
        case (.unreachable, _): notice(language.unreachable)
        case (.needsAddress, _): notice(language.needsAddress)
        }
    }

    // MARK: A day

    private func small(_ day: Day) -> some View {
        HeadlineColumn(text: day.headline, sizes: [20, 17, 15], finish: finish) { hasRoom in
            HStack(alignment: hasRoom ? .bottom : .center, spacing: 10) {
                if hasRoom {
                    JarView(count: day.jarCount, finish: finish)
                        .frame(width: 54 * JarView.aspectRatio, height: 54)
                    VStack(alignment: .leading, spacing: 6) {
                        count(day)
                        week(day)
                    }
                    .padding(.bottom, 3)
                } else {
                    count(day)
                    week(day)
                }
            }
        }
        .privacySensitive()
    }

    private func count(_ day: Day) -> some View {
        Text(day.jarCount, format: .number.grouping(.never))
            .font(.system(size: 17, weight: .medium).monospacedDigit())
            .foregroundStyle(finish.ink)
            .accessibilityLabel(language.memories(day.jarCount))
    }

    private func week(_ day: Day) -> some View {
        HStack(spacing: 4) {
            ForEach(day.weekRhythm.indices, id: \.self) { DayDot(day: day.weekRhythm[$0], finish: finish) }
        }
        .accessibilityElement()
        .accessibilityLabel(language.keptThisWeek(day.weekRhythm.count(where: \.kept)))
    }

    private func medium(_ day: Day) -> some View {
        HStack(spacing: 20) {
            JarView(count: day.jarCount, finish: finish)
            VStack(alignment: .leading, spacing: 6) {
                status(day)
                    .font(.system(size: 13).monospacedDigit())
                    .foregroundStyle(finish.muted)
                HeadlineColumn(text: day.headline, sizes: [24, 20, 17, 15], finish: finish) { hasRoom in
                    if hasRoom { weekWithLetters(day) }
                }
                .privacySensitive()
            }
        }
    }

    @ViewBuilder private func status(_ day: Day) -> some View {
        if day.kind == .kept {
            let kept = Text(language.keptToday).foregroundStyle(finish.accent)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 0) {
                    Text(language.memories(day.jarCount))
                    Spacer(minLength: 12)
                    kept
                }
                kept
            }
        } else {
            Text(language.memories(day.jarCount, in: day.year))
        }
    }

    private func weekWithLetters(_ day: Day) -> some View {
        HStack(spacing: 0) {
            ForEach(day.weekRhythm.indices, id: \.self) { index in
                let weekday = day.weekRhythm[index]
                if index > 0 { Spacer(minLength: 0) }
                VStack(spacing: 5) {
                    Text(language.letter(for: weekday))
                        .font(.system(size: 11, weight: weekday.isToday ? .semibold : .regular))
                        .foregroundStyle(weekday.isToday ? finish.ink : finish.muted)
                    DayDot(day: weekday, finish: finish)
                }
            }
        }
        .accessibilityElement()
        .accessibilityLabel(language.keptThisWeek(day.weekRhythm.count(where: \.kept)))
    }

    // MARK: No day

    @ViewBuilder private func notice(_ text: String) -> some View {
        let jar = JarView(count: 0, finish: finish)
        switch size {
        case .small:
            ViewThatFits(in: .vertical) {
                ForEach([17, 15], id: \.self) { fontSize in
                    VStack(alignment: .leading, spacing: 10) {
                        jar.frame(minHeight: 40, idealHeight: 40)
                        message(text, fontSize)
                    }
                }
                message(text, 15)
            }
        case .medium:
            HStack(spacing: 20) {
                jar
                message(text, 17)
            }
        }
    }

    private func message(_ text: String, _ fontSize: CGFloat) -> some View {
        Text(text)
            .font(.display(fontSize))
            .foregroundStyle(finish.ink)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// A headline above a footer, in the largest size that shows the whole text. A long
/// text first takes the room of the footer and only then ends in an ellipsis.
private struct HeadlineColumn<Footer: View>: View {
    let text: String
    let sizes: [CGFloat]
    let finish: Finish
    @ViewBuilder let footer: (_ hasRoom: Bool) -> Footer

    var body: some View {
        ViewThatFits(in: .vertical) {
            ForEach(sizes, id: \.self) { column($0, hasRoom: true) }
            column(sizes.last, hasRoom: false)
            column(sizes.last, hasRoom: false, isWhole: false)
        }
    }

    private func column(_ size: CGFloat?, hasRoom: Bool, isWhole: Bool = true) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(text)
                .font(.display(size ?? 15))
                .foregroundStyle(finish.ink)
                .fixedSize(horizontal: false, vertical: isWhole)
                .layoutPriority(1)
            Spacer(minLength: 8)
            footer(hasRoom)
        }
    }
}

private struct DayDot: View {
    let day: Day.Weekday
    let finish: Finish

    var body: some View {
        Circle()
            .fill(day.kept ? finish.accent : .clear)
            .overlay {
                if !day.kept {
                    Circle().strokeBorder(day.isToday ? finish.accent : finish.openDay, lineWidth: 1.25)
                }
            }
            .aspectRatio(1, contentMode: .fit)
            .frame(maxWidth: 8, maxHeight: 8)
    }
}
