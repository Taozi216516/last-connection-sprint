# Last Connection

**Code Olympics Winter Championship 2026 · Sprint**  
An offline departure board for the last ride home. Given a timetable and a deadline, it tells you when to leave, which transfers you can make, and how early to be at the stop if one service might be cancelled.

## Try it in under a minute

[Download the project](https://github.com/Taozi216516/last-connection-sprint/archive/refs/heads/main.zip), extract the folder and open `index.html` in a current browser. No install, sign-in, network requests or build step. Alternatively, clone this repository and open the same file.

1. The fictional Pier → Gate example has a deadline of 00:20 tomorrow and a five-minute transfer. The latest trip leaves at **23:40** and arrives at **00:12**.
2. Select row 5 to take the 23:57 Bank departure out of service. Leave at **23:25** instead and change at Market. You can keep this cancellation selected while changing the time limits.
3. Reset the example, then change the transfer to one minute. You can now leave at **23:44**.
4. Paste your own timetable. Print the route for a station with poor reception.

The green bar shows travel time, striped sections show transfers and the muted tail shows time left before the deadline. A transfer buffer measures minutes beyond the required minimum.

## Timetable format

```text
West End > North Pier 23:35 23:58
North Pier > Old Town 24:04 24:21
West End > Old Town 23:05 23:54
```

Each row is one directed, scheduled ride. Times use a single local service clock, from 00:00 to 47:59. Write 24:04 for four minutes after midnight on the second day. Row order is arbitrary. Blank rows keep their line numbers. Stop names are case-sensitive, with whitespace collapsed and up to 48 characters. A greater-than sign separates names. The input accepts 500 services and 64,000 characters at most. Editing the timetable restores all services because it can change the row numbers.

## What the guarantee means

You must be at the origin **and know which service is cancelled** by the suggested time. The route can change depending on that information. If even one cancellation breaks every on-time route, the planner tells you. There are no live feeds. Delays, cancellations announced en route, changes of time zone, changes of clock, through tickets, walking between stops and multiple disruptions are outside this model. Every change of row requires the chosen transfer interval. The first boarding and final arrival require no extra time.

## Two short arguments

Scan trips from latest departure to earliest. A usable onward service has to depart strictly later because every ride has positive duration. The first feasible departure recorded at each stop is sufficient. Anyone able to catch an earlier departure can also catch this later one. Link each chosen leg to its continuation. This costs O(n log n) time and O(n) space. The objective is latest departure. Ties follow the sorted scan order.

For single cancellations, first find the best route. Removing a service outside it cannot break that route or improve the optimum. Recompute only for each of its k legs. Take the minimum of the resulting latest departure times. A missing route is represented by −1, since 0 means midnight. The full comparison costs O((k+1)n log n) time and at most O(kn+n) space including alternatives.

## Verification

With Node 20 or later, run `node --test engine.test.cjs`. The tests use the built-in runner and an independent exhaustive search. They include every service minute, invalid inputs, whitespace, midnight, zero transfer time, 300 seeded comparisons and 1,024 individual cancellations across 255 small timetables.

Run the [official Sprint counter](https://codeolympics.com/winter-2026/sprint_count.py) from the repository root with `python3 sprint_count.py`. Production code consists of `engine.js`, `board.js`, `night.css` and `index.html`. The test file uses the official test naming convention.

## AI use

OpenAI Codex designed and implemented the route algorithm, user interface and sample timetable, wrote the documentation and tests, and checked the results against a separate exhaustive implementation. The application uses only built-in browser APIs. It makes no AI calls during use.
