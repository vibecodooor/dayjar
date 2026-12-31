import XCTest

final class DayjarTests: XCTestCase {
    // MARK: Address

    func testAddressAcceptsWhatPeopleType() {
        let expected = [
            "http://127.0.0.1:4180": "http://127.0.0.1:4180",
            " https://your-mac.your-tailnet.ts.net/ ": "https://your-mac.your-tailnet.ts.net",
            "your-mac.your-tailnet.ts.net": "https://your-mac.your-tailnet.ts.net",
            "your-mac.local:4180": "http://your-mac.local:4180",
            "192.168.1.20:4180": "http://192.168.1.20:4180",
            "localhost:4180": "http://localhost:4180",
            "HTTPS://jar.example/home/?lang=de#today": "https://jar.example/home",
        ]
        for (typed, address) in expected {
            XCTAssertEqual(JarAddress(typed)?.url.absoluteString, address, typed)
        }
    }

    func testAddressRejectsEverythingElse() {
        for typed in ["", "   ", "https://", "file:///etc/hosts", "javascript://alert", "dayjar://open"] {
            XCTAssertNil(JarAddress(typed), typed)
        }
    }

    func testWidgetEndpoint() {
        XCTAssertEqual(
            JarAddress("https://jar.example/home")?.widgetEndpoint(.german).absoluteString,
            "https://jar.example/home/api/widget?lang=de"
        )
    }

    func testTapLeadsBackToTheSameAddress() throws {
        let address = try XCTUnwrap(JarAddress("http://your-mac.local:4180/a&b"))
        XCTAssertEqual(JarAddress(tapURL: try XCTUnwrap(address.tapURL)), address)
    }

    func testTapOpensWebAddressesOnly() throws {
        for link in ["dayjar://open?address=file:///etc/hosts", "dayjar://open", "dayjar://other?address=https://jar.example"] {
            XCTAssertNil(JarAddress(tapURL: try XCTUnwrap(URL(string: link))), link)
        }
    }

    // MARK: Answer of the server

    func testReadsTheAnswerOfTheServer() throws {
        let body = """
        {"date":"2027-06-17","lang":"en","kind":"prompt_waiting","headline":"Who made you laugh today?","year":2027,
         "jarCount":142,"streakDays":4,"url":"http://127.0.0.1:4180",
         "weekRhythm":[{"date":"2027-06-17","weekdayIndex":4,"kept":false,"isToday":true}]}
        """
        let day = try JSONDecoder().decode(Day.self, from: Data(body.utf8))
        XCTAssertEqual(day.kind, .promptWaiting)
        XCTAssertEqual(day.headline, "Who made you laugh today?")
        XCTAssertEqual(day.jarCount, 142)
        XCTAssertEqual(day.weekRhythm, [.init(weekdayIndex: 4, kept: false, isToday: true)])
    }

    func testMissingAddressAndMissingServer() async {
        let missing = await JarClient.read(nil, .english)
        XCTAssertEqual(missing, .needsAddress)
        // Port 9 is the discard service, which no Mac runs.
        let unreachable = await JarClient.read(JarAddress("http://127.0.0.1:9"), .english)
        XCTAssertEqual(unreachable, .unreachable)
    }

    /// Runs only with the address of a test jar: TEST_RUNNER_DAYJAR_URL=http://127.0.0.1:4297
    func testReadsARunningServer() async throws {
        guard let address = ProcessInfo.processInfo.environment["DAYJAR_URL"] else { throw XCTSkip("No DAYJAR_URL") }
        guard case .day(let day) = await JarClient.read(JarAddress(address), .german) else { return XCTFail("Not reachable") }
        XCTAssertEqual(day.weekRhythm.count, 7)
        XCTAssertFalse(day.headline.isEmpty)
        let notDayjar = await JarClient.read(JarAddress("\(address)/api/health"), .german)
        XCTAssertEqual(notDayjar, .unreachable)
    }

    // MARK: Refresh

    func testRefreshesAfterMidnightAndSoonerWhenUnreachable() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try XCTUnwrap(TimeZone(identifier: "Europe/Vienna"))
        let time = { (hour: Int, minute: Int) in
            calendar.date(from: DateComponents(year: 2027, month: 6, day: 17, hour: hour, minute: minute))!
        }
        let next = { RefreshSchedule.next(after: $0, isReachable: $1, calendar: calendar) }
        XCTAssertEqual(next(time(20, 0), true), time(20, 30))
        XCTAssertEqual(next(time(20, 0), false), time(20, 15))
        XCTAssertEqual(next(time(23, 50), true), time(24, 1))
    }

    // MARK: Jar

    /// Expected values come from `pileSlots()` in web/jar.mjs.
    func testSlipsLieWhereTheWebAppPutsThem() throws {
        let places = SlipPlace.all
        XCTAssertEqual(places.count, 60)
        let first = places[0], last = try XCTUnwrap(places.last)
        XCTAssertEqual(first.x, 227.49080450367182, accuracy: 1e-9)
        XCTAssertEqual(first.degrees, 15.731661170721054, accuracy: 1e-9)
        XCTAssertEqual(last.x, 270.94479263201356, accuracy: 1e-9)
        XCTAssertEqual(last.y, 138.85857424369925, accuracy: 1e-9)
        XCTAssertEqual(last.scale, 0.9881330690905452, accuracy: 1e-9)
        XCTAssertFalse(last.opensLeft)
    }
}
