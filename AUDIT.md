# Data audit: `data/filings.json`

Company: Tarangini Packaging Private Limited (made up; the file says so in its `note`).
Read by hand: all 19 records. There are 18 different filing IDs, because S1081 appears twice.
The file itself is not edited. All handling happens in the browser, in memory.

## Every record

| # | ID | Form | Filed (as written) | Year | Main values (as written) | Result |
|---|---|---|---|---|---|---|
| 1 | S1001 | Incorporation | 2016-07-11 | none | capital ₹1,00,000; Meera Joshi, Arvind Rao | Used |
| 2 | S1014 | Accounts | 2017-10-28 | 2016-17 | 1840000 / -310000 **rupees** | Converted to lakh |
| 3 | S1015 | Annual return | 2017-11-26 | 2016-17 | 2 shareholders | Used |
| 4 | S1042 | Accounts | 2018-10-30 | 2017-18 | 96.4 / 4.1 lakhs | Used |
| 5 | S1043 | Annual return | 2018-11-29 | 2017-18 | 2 shareholders | Used |
| 6 | S1077 | Share allotment | 2019-02-15 | none | 15,000 shares, ₹45,00,000 | Used |
| 7 | S1081 | Accounts | **29/10/2019** | 2018-19 | 214.7 / 18.2 lakhs | Copy, not counted |
| 8 | S1081 | Accounts | 2019-10-29 | 2018-19 | 214.7 / 18.2 lakhs | Used |
| 9 | S1102 | Loan registered | 2020-01-20 | none | Sample Bank, ₹1,20,00,000 | Used |
| 10 | S1129 | Accounts | 2021-01-12 | 2019-20 | 198.3 / -22.6 lakhs | Used |
| 11 | S1130 | Director left | 2020-12-02 | none | Arvind Rao | Used |
| 12 | S1131 | Director joined | 2020-12-02 | none | Farah Khan | Used |
| 13 | S1166 | Accounts | 2022-10-27 | 2021-22 | 402.9 / 31.5 lakhs | Replaced by S1171 |
| 14 | S1171 | Accounts, "Revised" | 2022-12-15 | 2021-22 | 412.9 / 29.8 lakhs | Used |
| 15 | S1190 | Loan repaid | **2019-06-30** | none | Sample Bank, ₹1,20,00,000 | Date not used |
| 16 | S1204 | Accounts | 2023-10-29 | 2022-23 | 6.38 / 0.54 **crores** | Converted to lakh |
| 17 | S1205 | Annual return | 2023-11-28 | 2022-23 | 5 shareholders | Used |
| 18 | S1239 | Accounts | 2024-10-30 | 2023-24 | 8.91 / 0.77 **"lakhs"** | Read as crores |
| 19 | S1266 | Accounts | 2025-10-30 | 2024-25 | 1124.6 / 102.3 lakhs | Used |

## Real problems

**1. FY 2023-24 is in the wrong unit (S1239).**
Evidence: as lakhs, revenue is 638 → 8.91 → 1,124.6. That is a 72-times fall and then a 126-times jump. As crores it is 638 → 891 → 1,124.6. The profit margin (8.6%) also sits between its neighbours (8.5% and 9.1%), but a margin is the same in any unit, so that only shows the two figures belong together.
Handling: read as crores, giving revenue ₹891 lakh and profit ₹77 lakh. Marked "Unit corrected" wherever it is shown in the charts, table and timeline.
Confidence: high, but it is our reading. No corrected filing exists in the file.

**2. The loan is repaid before it is registered (S1190, S1102).**
Evidence: repaid 2019-06-30, registered 2020-01-20, same lender and amount. S1190's number falls between S1171 (15 Dec 2022) and S1204 (29 Oct 2023), so it may really have been filed in that period.
Handling: both filings kept; the repayment date is not used and no new date is guessed. Shown under "Date unclear".
Confidence: high that something is wrong. Low on what the true date is. Another possible reading is an earlier loan of the same size whose registration is not in the file.

**3. FY 2021-22 was filed twice with different figures (S1166, S1171).**
Evidence: revenue 402.9 → 412.9, profit 31.5 → 29.8. S1171 is later and marked "Revised". Revenue went up while profit went down; the file does not say why.
Handling: S1171 used; S1166 stays visible on the timeline.
Confidence: high.

**4. S1081 appears twice.**
Evidence: same ID, form, year, unit and figures. Only the date format differs. 29/10/2019 can only be 29 October, as there is no month 29.
Handling: counted once.
Confidence: high.

**5. Three units are mixed (rupees, lakhs, crores).**
Evidence: S1014 is in rupees, S1204 in crores, the rest say lakhs.
Handling: all held as whole rupees and shown in lakh. S1014 → 18.4 and loss 3.1. S1204 → 638 and 54.
Confidence: high.

## Missing from the file

**6. No accounts for FY 2020-21.** S1130 and S1131 were filed in that year, so the company was active. Shown as a gap, never zero. Growth is not calculated across it. Confidence: high.

**7. Annual returns are missing for 6 of 9 years:** 2018-19, 2019-20, 2020-21, 2021-22, 2023-24, 2024-25. The shareholder count is therefore from FY 2022-23. Confidence: high.

**8. FY 2025-26 accounts are not in the file.** They would normally be due by 30 October 2026. The file has no "created on" date, so it may simply be older. This finding depends on today's date. Confidence: medium.

## Unusual, but may be fine (nothing changed)

**9. Shareholders go from 2 (S1043, FY 2017-18) to 5 (S1205, FY 2022-23).** The share issue in S1077 may explain it, but no names, holdings or total share count are given. So ownership cannot be worked out, and we do not show it. Confidence: high on the counts.

**10. FY 2019-20 accounts came in January 2021 (S1129).** Other years came in October. The government extended annual meetings for that year to 31 December 2020, which makes accounts due by about 30 January 2021 ([TaxGuru](https://taxguru.in/?p=746425), [BloombergQuint](https://www.bloombergquint.com/business/companies-get-more-time-to-conduct-annual-general-meetings)). So this may be on time. Confidence: high.

**11. S1129 has a lower number than S1130 and S1131 but a later date.** So number order is not fully reliable, which is why it is only a clue in point 2. Confidence: medium.

## Checked and found fine

- **Directors.** Arvind Rao was on the first board and left the day Farah Khan joined. That leaves Meera Joshi and Farah Khan. The annual returns do not name directors, so this cannot be cross-checked.
- **Shares.** 15,000 shares for ₹45,00,000 is exactly ₹300 each. S1001 gives ₹1,00,000 of capital but no share count, so the two cannot be compared.
- **Losses.** FY 2016-17 (-3.1 lakh) and FY 2019-20 (-22.6 lakh) are filed as negatives and look real.
- **First year.** FY 2016-17 starts on 11 July 2016, so it is not a full year. Marked "Part year".
- **Filing date is not event date.** For director, share and loan filings we only know when the form was filed.
