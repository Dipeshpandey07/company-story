# Testing

## How to run

```
npm test                              # 32 rule tests, needs only Node 20+
python3 tests/page_check.py           # 137 browser checks (pip install playwright; playwright install chromium)
python3 tests/page_check.py <url>     # the same checks on a live site
```

## Results on 27 December 2026

- Rule tests: 32 of 32 pass.
- Browser checks: 137 of 137 pass, three runs in a row, in Chromium.

## What is covered

- **Cleaning rules:** dates, years, units, copies, revisions, clashes, loans, directors, missing years, plus 1,500 files of random junk.
- **Every number on the page.** `page_check.py` works them out again from the raw JSON in Python, with exact decimals and none of the site's code. It compares the key numbers, story sentences 1 and 2, chart labels, bar sizes, table, timeline and "original vs used" values. It then sweeps the page text: all 69 different numbers had to be explained.
- **Raw records:** the filing window shows each of the 18 IDs exactly as in the file.
- **Files:** empty, broken, wrong shape, no filings, over 5 MB, 500 filings, code hidden in names, 780-letter names.
- **Layout:** 320, 360, 759, 768, 1024 and 1440px. No sideways scroll, no overlapping chart labels. I also looked at screenshots at 360 and 1440px.
- **Keyboard:** every control reached by Tab with a visible outline; Enter opens; Escape closes and returns focus.
- **Contrast:** lowest text contrast is 6.77:1 (4.5:1 needed).
- **Do the tests notice mistakes?** I broke the code on purpose in four ways (unit rule off, old filing used, wrong lakh size, wrong bar scale). Tests failed each time.

## Real failures and fixes

In the site:

| Found by | Problem | Fix |
|---|---|---|
| Reading my code | A form or unit named `constructor` would match JavaScript's own built-in names | Lookups now use a `Map`; test added |
| First output | The opening story had 4 sentences, not 2-3 | First two merged; test added |
| Screenshot | Dates and years split across lines on phones ("2019-06-" / "30") | Dates, years and amounts now stay on one line |
| Screenshot | The old FY 2021-22 figures were credited to S1171, but came from S1166 | Label now says "S1166, then S1171" |
| Screenshot | Key numbers ran past the first screen at 1440px | Filing numbers moved under the labels |
| Browser check | Very large amounts pushed the page sideways at 360px | Room for labels now depends on their length |
| Screenshot | Filing window was cut off on phones (caused by my date fix above) | Stacked layout; check added |
| Screenshot | Section lines did not reach the page edge; a style rule was being overridden | Rule corrected |

In the tests themselves:

| Problem | Fix |
|---|---|
| Number sweep read "2020," with its comma as an unknown number | Pattern corrected |
| Tab check counted 8 buttons inside a closed section | Counts visible controls only |
| Expected 100 years in the 500-filing file; 101 is right (one year has only a director change) | Expectation corrected |
| The page's security policy blocked a test helper | Helper replaced, policy kept |
| File picker check failed now and then | Listener is set up earlier |
| A deliberately broken copy overwrote a screenshot and looked like a real chart bug | Tests no longer save shared screenshots; bar-size check added for 500 filings |

## Not tested

- Safari, Firefox, and real phones.
- A real screen reader. Labels, headings and table structure are in place, but nobody has listened to it.
- Printing and Windows high-contrast mode (styles exist, not checked).
