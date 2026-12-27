# Company story

One page that turns a company's filings into a story a business owner, CA or lawyer can read in a minute. The example company is made up.

Plain HTML, CSS and JavaScript. No backend, no build step, no trackers. A file you open stays in your browser.

## Run it

```
npm start        # then open http://localhost:8080
npm test         # rule tests
```

It needs a local server because browsers block JavaScript modules on `file://`.

## How the parts connect

```
filings.json → load.js → clean.js → issues.js → story.js → display.js
```

| File | Job |
|---|---|
| `js/load.js` | Read and check the file, then freeze the raw data |
| `js/clean.js` | Tidy one filing at a time: dates, years, units |
| `js/issues.js` | Compare filings, choose the value to use, record why |
| `js/story.js` | Write sentences, key numbers, chart rows and the timeline |
| `js/display.js` | Put it on the page, as plain text only |
| `js/app.js` | Connects the steps and the "Open another file" button |
| `js/format.js` | Shared wording for money, dates and years |

Every cleaned value carries its filing ID, position in the file, original value, and reason. Press any filing number on the page to see them beside the raw record.

## Decisions

- **Lakh everywhere.** Most filings already use it, so figures match the source.
- **A unit is corrected only when both neighbouring years agree** and exactly one other unit fits. In the first or last year we only raise a flag.
- **Impossible dates are set aside, never replaced.**
- **If two sets of accounts disagree** and none is clearly the latest revision, the year is a gap.
- **One accent colour,** a darker shade of FileSure's purple. Losses use dark stripes, a label and the other side of zero, so they do not rely on colour. FileSure's logo is not used.

## Limits

- Reads the eight form types in the example. Others are listed by name only.
- Two wrong units in a row would be flagged, not corrected.
- `05/06/2020` is read as 5 June, the Indian order, and flagged.
- The deadline checks assume a year ending 31 March and ignore special extensions, except FY 2019-20.
- Files up to 5 MB. English only.
- A reading aid, not legal, tax or audit advice.

See [AUDIT.md](AUDIT.md) for the data and [TESTING.md](TESTING.md) for the checks. `ai-chats/` is for exported chats.

Font: Anek Latin by Ek Type, SIL Open Font License (`fonts/OFL-LICENSE.txt`).
