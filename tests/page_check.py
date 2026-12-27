"""Opens the real page in Chromium and checks it.

The numbers are worked out again here, in Python with exact decimals, straight
from data/filings.json. None of the site's own code is used for that.
Run:  python3 tests/page_check.py [url]     (needs: pip install playwright)
"""
import json, re, sys, tempfile, threading, time
from decimal import Decimal as D
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RAW = json.loads((ROOT / "data/filings.json").read_text(), parse_float=D, parse_int=D)
fails, passed = [], 0

def check(name, ok, info=""):
    global passed
    if ok: passed += 1
    else: fails.append(f"{name}  {info}"); print("FAIL", name, info)

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

if len(sys.argv) > 1: URL = sys.argv[1]
else:
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = f"http://127.0.0.1:{srv.server_port}/"

# ---- Work the numbers out again --------------------------------------------------
F = {}
for r in RAW["filings"]: F[r["id"]] = r          # S1081: second copy, same figures
IN_LAKH = {"rupees": D(1) / D(100000), "lakhs": D(1), "crores": D(100)}
def lk(sid, field, unit=None): return F[sid][field] * IN_LAKH[unit or F[sid]["unit"]]
def g(x, places=2):                               # Indian grouping, no trailing zeros
    x = abs(x).quantize(D(1).scaleb(-places), rounding="ROUND_HALF_UP")
    s = f"{x:f}"; s = s.rstrip("0").rstrip(".") if "." in s else s
    whole, _, frac = s.partition(".")
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        parts = []
        while head: parts.insert(0, head[-2:]); head = head[:-2]
        whole = ",".join(parts + [tail])
    return whole + (f".{frac}" if frac else "")
USED = {"2016-17": ("S1014", None), "2017-18": ("S1042", None), "2018-19": ("S1081", None), "2019-20": ("S1129", None), "2020-21": None,
        "2021-22": ("S1171", None), "2022-23": ("S1204", None), "2023-24": ("S1239", "crores"), "2024-25": ("S1266", None)}
rev = {y: u and lk(u[0], "revenue", u[1]) for y, u in USED.items()}
pro = {y: u and lk(u[0], "profit", u[1]) for y, u in USED.items()}
def money(x): return ("loss of " if x < 0 else "") + f"₹{g(x)} lakh"
growth = (rev["2024-25"] / rev["2023-24"] - 1) * 100
margin = pro["2024-25"] / rev["2024-25"] * 100
raised, shares = F["S1077"]["raised_inr"], F["S1077"]["shares"]
loan = F["S1102"]["amount_inr"]
KEY = [
    ("Revenue, FY 2024-25", f"₹{g(rev['2024-25'])} lakh", f"Up {g(growth, 1)}% on FY 2023-24, using our corrected figure"),
    ("Profit, FY 2024-25", f"₹{g(pro['2024-25'])} lakh", f"{g(margin, 1)}% of revenue"),
    ("Raised by issuing shares", f"₹{g(raised / 100000)} lakh", f"{g(shares)} shares at ₹{g(raised / shares)} each, February 2019"),
    ("Loan from Sample Bank", f"₹{g(loan / 100000)} lakh", "Repayment filed, but its date is not reliable"),
    ("Directors", "2", "Meera Joshi and Farah Khan"),
    ("Shareholders", g(F["S1205"]["shareholders"]), "In FY 2022-23, the latest annual return"),
]
def result(x): return ("a loss of " if x < 0 else "a profit of ") + f"₹{g(x)} lakh"
def shown(sid, unit=None): return f"revenue of ₹{g(lk(sid, 'revenue', unit))} lakh and {result(lk(sid, 'profit', unit))}."
LINES = {"S1001": f"Company incorporated with ₹{g(F['S1001']['capital_inr'] / 100000)} lakh of capital. First directors: Meera Joshi and Arvind Rao.",
    "S1166": "First version showed " + shown("S1166") + " Not used.", "S1171": "Revised accounts show " + shown("S1171"), "S1239": "Accounts show " + shown("S1239", "crores"),
    "S1077": f"Issued {g(shares)} new shares, raising ₹{g(raised / 100000)} lakh (₹{g(raised / shares)} a share).",
    "S1102": f"Loan registered: ₹{g(loan / 100000)} lakh, Sample Bank.", "S1190": f"Loan repaid: ₹{g(F['S1190']['amount_inr'] / 100000)} lakh, Sample Bank.",
    "S1130": "Arvind Rao left as a director.", "S1131": "Farah Khan joined as a director."}
for s in ("S1014", "S1042", "S1081", "S1129", "S1204", "S1266"): LINES[s] = "Accounts show " + shown(s)
for s in ("S1015", "S1043", "S1205"): LINES[s] = f"Annual return shows {g(F[s]['shareholders'])} shareholders."
STORY = [f"Incorporated in July 2016, this company reported revenue of ₹{g(rev['2024-25'])} lakh (about ₹{g(rev['2024-25'] / 100)} crore) and {result(pro['2024-25'])} in FY 2024-25.",
    f"It made a loss in {' and '.join('FY ' + y for y in pro if pro[y] is not None and pro[y] < 0)}, and a profit in the other {sum(1 for v in pro.values() if v is not None and v > 0)} years we have accounts for; FY 2020-21 is missing from the file."]
CHANGES = [  # original, used
    ("8.91 lakhs", f"8.91 crores, which is {money(rev['2023-24'])}"), ("0.77 lakhs", f"0.77 crores, which is {money(pro['2023-24'])}"),
    ("2019-06-30", "Date unclear"),
    (money(lk("S1166", "revenue")), money(rev["2021-22"])), (money(lk("S1166", "profit")), money(pro["2021-22"])),
    ("29/10/2019 and 2019-10-29", "2019-10-29"),
    ("1840000 rupees", money(rev["2016-17"])), ("-310000 rupees", money(pro["2016-17"])), ("6.38 crores", money(rev["2022-23"])), ("0.54 crores", money(pro["2022-23"])),
    ("Not in the file", "Gap")]
MONTHS = "January February March April May June July August September October November December".split()
def say(iso): y, m, d = iso.split("-"); return f"{int(d)} {MONTHS[int(m) - 1]} {y}"

def upload(page, text, name="x.json"):
    p = Path(tempfile.mkdtemp()) / name; p.write_text(text, encoding="utf-8")
    page.evaluate("document.getElementById('status').textContent=''")
    page.set_input_files("#file", str(p))
    for _ in range(300):                          # the page's security policy blocks wait_for_function
        if page.evaluate("document.getElementById('status').textContent"): return
        time.sleep(0.02)
    raise TimeoutError(name)

NO_OVERFLOW = """() => { const w = document.documentElement.clientWidth;
  const inScroll = e => { for (let p = e; p; p = p.parentElement) if (['auto','scroll'].includes(getComputedStyle(p).overflowX) && p !== document.documentElement) return true; return false; };
  return { page: document.documentElement.scrollWidth <= w, out: [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) && !e.closest('.visually-hidden,.skip') && !inScroll(e); }).slice(0, 5).map(e => e.className + '|' + e.textContent.slice(0, 40)) }; }"""
CONTRAST = """() => { const lum = c => { const v = c.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const rgb = s => s.match(/[\\d.]+/g).map(Number); const bad = []; let low = 99;
  for (const e of document.querySelectorAll('body *')) { if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; if (!e.getClientRects().length || e.closest('.visually-hidden,.skip,noscript')) continue;
    let b = e; while (b && rgb(getComputedStyle(b).backgroundColor)[3] === 0) b = b.parentElement; const bg = b ? rgb(getComputedStyle(b).backgroundColor) : [255, 255, 255];
    const a = lum(rgb(getComputedStyle(e).color)), c = lum(bg), r = (Math.max(a, c) + .05) / (Math.min(a, c) + .05); low = Math.min(low, r); if (r < 4.5) bad.push(r.toFixed(2) + ' ' + e.textContent.slice(0, 30)); }
  return { bad, low: low.toFixed(2) }; }"""
LABELS = """() => { const bad = []; document.querySelectorAll('.bars').forEach(ol => { const r = [...ol.querySelectorAll('.val,.gap,.yr')].map(e => [e.textContent, e.getBoundingClientRect()]);
  r.forEach(([t, a], i) => r.slice(i + 1).forEach(([u, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) bad.push(t + ' / ' + u); })); }); return bad; }"""

with sync_playwright() as p:
    b = p.chromium.launch()
    errors = []
    def new(w, h, **k):
        pg = b.new_page(viewport={"width": w, "height": h}, **k)
        pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        pg.goto(URL); pg.wait_for_selector("#h-found"); pg.evaluate("document.fonts.ready"); return pg
    pg = new(1440, 900)

    # ---- Numbers ----
    key = pg.evaluate("[...document.querySelectorAll('.numbers dl>div')].map(d=>[d.querySelector('dt').textContent,d.querySelector('.big').textContent,d.querySelector('.detail').textContent])")
    check("key numbers", [tuple(k) for k in key] == KEY, f"{key}\n   want {KEY}")
    story = pg.evaluate("[...document.querySelectorAll('.lead,.lead-more')].map(e=>e.textContent)")
    check("story sentences", story[:2] == STORY and len(story) in (2, 3), f"{story}\n   want {STORY}")
    charts = pg.evaluate("[...document.querySelectorAll('.bars')].map(o=>[...o.children].map(l=>[l.querySelector('.yr').firstChild.nextSibling.textContent,(l.querySelector('.val')||{}).textContent??null,(l.querySelector('.bar')||{getBoundingClientRect:()=>({height:0})}).getBoundingClientRect().height]))")
    for name, data, got in (("revenue", rev, charts[0]), ("profit", pro, charts[1])):
        want = [(y[2:], None if v is None else ("Loss " if v < 0 else "") + g(v)) for y, v in data.items()]
        check(f"{name} chart labels", [(a, c) for a, c, _ in got] == want, f"{got} want {want}")
        top = max(v for v in data.values() if v is not None); unit = max(h for *_, h in got) / float(top)
        check(f"{name} bar sizes match values", all(abs(h - max(2, abs(float(v or 0)) * unit) * (v is not None)) < 1.1 for (_, _, h), v in zip(got, data.values())), str(got))
    check("missing year has a gap, no bar", pg.locator(".bars li:nth-child(5) .gap").count() == 2 and pg.locator(".bars li:nth-child(5) .bar").count() == 0)
    lines = pg.evaluate("[...document.querySelectorAll('.year li')].map(l=>[l.querySelector('.chip').textContent,l.firstChild.textContent,l.querySelector('.meta span:not(.chips)').textContent])")
    check("timeline has every filing once", sorted(x[0] for x in lines) == sorted(F), str(lines))
    for sid, text, when in lines:
        check(f"timeline {sid}", text == LINES[sid], f"{text} want {LINES[sid]}")
        check(f"timeline date {sid}", say(F[sid]["filed"]) in when, when)
    rows = pg.evaluate("[...document.querySelectorAll('.changes tbody tr')].map(r=>[...r.querySelectorAll('td')].map(t=>t.textContent))")
    check("original and used values", [tuple(r) for r in rows] == CHANGES, f"{rows}\n   want {CHANGES}")
    pg.locator(".table-view summary").click()
    tbl = pg.evaluate("[...document.querySelectorAll('.table-view tbody tr')].map(r=>[...r.children].slice(0,3).map(t=>t.textContent))")
    lab = lambda v: "No accounts" if v is None else ("Loss " if v < 0 else "") + g(v)
    check("table view", tbl == [[f"FY {y}", lab(rev[y]), lab(pro[y])] for y in rev], str(tbl))

    # Sweep: every other number in the text must be explained by something here.
    known = set()
    def note(*xs):
        for x in xs: known.update(re.findall(r"\d+(?:,\d+)*(?:\.\d+)?", str(x)))
    note(*(v for r in RAW["filings"] for v in r.values())); note(*(say(r["filed"]) for r in F.values())); note(*(x for k in KEY for x in k)); note(*LINES.values(), *STORY); note(*(x for c in CHANGES for x in c))
    note(*(y for y in USED), *(y[2:] for y in USED)); note(*(g(v) for d in (rev, pro) for v in d.values() if v is not None))
    note(g(lk("S1239", "revenue")))                                  # 8.91 lakh, as filed
    returns = {F[s]["financial_year"] for s in ("S1015", "S1043", "S1205")}
    note(len(USED) - len(returns), len(USED))                        # returns missing for 6 of 9 years
    note("100 lakh is 1 crore", "30 October", "31 December 2020", "2025-26", "2026")  # fixed wording and filing deadlines
    tokens = set(re.findall(r"\d+(?:,\d+)*(?:\.\d+)?", re.sub(r"\bS\d{4}\b", "", pg.evaluate("document.querySelector('main').innerText"))))
    check("no unexplained number anywhere on the page", tokens <= known, str(tokens - known))
    print(f"  {len(tokens)} different numbers on the page, all explained" if tokens <= known else "")

    # ---- Source window: raw record is shown unchanged ----
    for sid in F:
        pg.locator(".timeline .chip", has_text=sid).first.click()
        raws = [json.loads(t) for t in pg.evaluate("[...document.querySelectorAll('#source pre')].map(e=>e.textContent)")]
        want = [json.loads(json.dumps(r, default=float)) for r in RAW["filings"] if r["id"] == sid]
        check(f"raw record in window {sid}", raws == want, str(raws)); pg.keyboard.press("Escape")
    pg.locator(".timeline .chip", has_text="S1239").click()
    check("window shows corrected value and reason", "₹891 lakh" in pg.inner_text("#source") and "read as “crores”" in pg.inner_text("#source"))
    pg.keyboard.press("Escape")

    # ---- Keyboard ----
    choosers = []; pg.on("filechooser", lambda c: choosers.append(c)); pg.reload(); pg.wait_for_selector("#h-found"); pg.keyboard.press("Tab")
    check("first Tab is the skip link", pg.evaluate("document.activeElement.className") == "skip")
    pg.keyboard.press("Tab"); check("then Open another file", pg.evaluate("document.activeElement.id") == "choose")
    pg.keyboard.press("Enter")
    for _ in range(100):
        if choosers: break
        pg.wait_for_timeout(30)
    check("Enter opens the file picker", len(choosers) == 1)
    seen, ring = 0, True
    for _ in range(200):
        pg.keyboard.press("Tab")
        t = pg.evaluate("(()=>{const e=document.activeElement;return [e.tagName,getComputedStyle(e).outlineStyle]})()")
        if t[0] == "BODY": break
        seen += 1; ring &= t[1] != "none"
    count = pg.evaluate("[...document.querySelectorAll('main button, main summary')].filter(e=>e.checkVisibility()).length")
    check("Tab reaches every control, always with a visible ring", seen == count and ring, f"{seen}/{count} ring={ring}")
    chip = pg.locator(".chip").first; chip.focus(); pg.keyboard.press("Enter")
    check("Enter opens a filing", pg.evaluate("document.getElementById('source').open")); pg.keyboard.press("Escape")
    check("Escape closes it and focus returns", pg.evaluate("!document.getElementById('source').open && document.activeElement.className==='chip'"))

    # ---- Layout and contrast at several widths ----
    for w, h in ((320, 640), (360, 780), (759, 900), (768, 1024), (1024, 768), (1440, 900)):
        q = new(w, h); q.locator(".table-view summary").click()
        o = q.evaluate(NO_OVERFLOW); check(f"no sideways overflow at {w}px", o["page"] and not o["out"], str(o))
        l = q.evaluate(LABELS); check(f"no chart labels overlap at {w}px", not l, str(l))
        q.locator(".chip", has_text="S1239").first.click(); d = q.evaluate("(()=>{const d=document.getElementById('source');return d.scrollWidth<=d.clientWidth})()"); check(f"filing window fits at {w}px", d); q.keyboard.press("Escape")
        c = q.evaluate(CONTRAST); check(f"text contrast is 4.5:1 or better at {w}px", not c["bad"], str(c))
        if w == 1440: print("  lowest text contrast", c["low"])
        small = q.evaluate("[...document.querySelectorAll('button')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().height<24||e.getBoundingClientRect().width<24)).length"); check(f"buttons at least 24px at {w}px", small == 0)
        q.close()

    # ---- Other files ----
    for w in (360, 1440):
        q = new(w, 800)
        for name, text, title in (("empty", "", "This file is empty"), ("broken", '{"company":"A","filings":[{"id":', "This file is not valid JSON"), ("array", "[1,2]", "This file has a different layout"),
                                  ("wrong list", '{"filings":[1,null]}', "We could not read any filing in this file"), ("no filings", '{"company":"A","filings":[]}', "There are no filings in this file"), ("too big", " " * (5 * 1024 * 1024 + 2), "This file is too big")):
            upload(q, text); check(f"{name} file at {w}px", q.inner_text("h1") == title and q.evaluate(NO_OVERFLOW)["page"], q.inner_text("h1"))
        q.locator("#back").click(); q.wait_for_selector("#h-found"); check("back to the example", "Tarangini" in q.inner_text("h1"))
        evil = '<img src=x onerror="window.hacked=1"><script>window.hacked=1</script>'
        upload(q, json.dumps({"company": evil, "note": evil, "filings": [{"id": evil, "form": evil, "filed": evil}, {"id": "X1", "form": "Director joined", "filed": "2020-01-01", "name": evil}, {"id": "X2", "form": "Accounts", "filed": "2020-10-01", "financial_year": "2019-20", "unit": evil, "revenue": evil, "profit": 1, "__proto__": {"a": 1}}]}))
        q.locator(".chip").first.click(); q.wait_for_timeout(200)
        check(f"filing window fits long text at {w}px", q.evaluate("(()=>{const d=document.getElementById('source');return d.scrollWidth<=d.clientWidth})()"))
        check(f"code inside a file does not run at {w}px", q.evaluate("window.hacked===undefined && !document.querySelector('main img, main script, dialog img')")); q.keyboard.press("Escape")
        long = "Sri" + "Venkateshwara" * 60; words = "Very Long Name " * 40
        for nm in (long, words):
            upload(q, json.dumps({"company": nm, "filings": [{"id": "L" * 200, "form": "Incorporation", "filed": "2016-05-01", "capital_inr": 100000, "directors": [nm, nm + "2"]}, {"id": "L2", "form": "Loan registered", "filed": "2018-01-01", "lender": nm, "amount_inr": 99999999999999}, {"id": "L3", "form": "Accounts", "filed": "2018-10-01", "financial_year": "2017-18", "unit": "crores", "revenue": 98765432.12, "profit": -98765432.12}]}))
            o = q.evaluate(NO_OVERFLOW); check(f"very long names at {w}px", o["page"] and not o["out"], str(o))
            check(f"long name can be read in full at {w}px", nm.strip() == q.evaluate("document.querySelector('.story details p').textContent"))
        fs = [{"id": f"B{i}", "form": "Accounts" if i % 5 == 0 else "Director joined", "filed": f"{1920 + i // 5}-10-{10 + i % 9}", "financial_year": f"{1919 + i // 5}-{(1920 + i // 5) % 100:02d}", "unit": "lakhs", "revenue": 50 + i, "profit": (i % 40) - 10, "name": f"Person {i}"} for i in range(500)]
        t0 = time.time(); upload(q, json.dumps({"company": "Big Company Limited", "filings": fs})); dt = time.time() - t0
        o = q.evaluate(NO_OVERFLOW); check(f"500 filings at {w}px ({dt:.2f}s)", o["page"] and not o["out"] and dt < 3 and q.locator(".bars").first.locator("li").count() == 100, str(o))
        l = q.evaluate(LABELS); check(f"500 filings, labels do not overlap at {w}px", not l, str(l[:3]))
        hs = q.evaluate("[...document.querySelectorAll('.bars')[0].querySelectorAll('.bar')].map(e=>e.getBoundingClientRect().width)")
        check(f"500 filings, bar sizes match values at {w}px", all(abs(h - (50 + 5 * n) / 545 * hs[-1]) < 1.1 for n, h in enumerate(hs)), str(hs[:4]))
        more = q.locator(".timeline > .more-row .more"); more.click(); check("Show more opens every year (100 with accounts, 1 with only a director change)", q.locator(".timeline .year").count() == 101, str(q.locator(".timeline .year").count()))
        q.close()
    check("no errors in the browser console", not errors, str(errors[:3]))
    b.close()
print(f"\n{passed} checks passed, {len(fails)} failed")
sys.exit(bool(fails))
