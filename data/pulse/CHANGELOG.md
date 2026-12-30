# The Build-Out Pulse — method changelog

Every change to how the number is made is logged here with a date and a version. Printed values are never silently restated; revisions are listed in `revisions.json` with the first print beside the revised value.

## v1.3.1 — 30 December 2026 (coverage, no method change)
- **The rounds list.** The list of funding rounds behind capital breadth went from 262 rounds in the past twelve months to 778. Rounds missing from it were found in company releases, SEC filings and the trade press, each opened and checked. The daily reader now opens the story behind each headline, so it takes the sum of new shares and not a total that includes loans or existing shares.
- **What moves.** Capital breadth rises in every month, because a company that raised and was missing from the list now counts: April reads 65.7 (42.5 before), August 61.8 (50.3), November 60.5 (56.5). The headline hiring number does not use the list and does not move.
- **What the list still can't say.** It begins in December 2025, so "no round in twelve months" means "none on our list", and is thin evidence until 2027.
- No printed month is restated.

## v1.3 — 29 December 2026 (reading guard)
- **Reading-change guard.** A company whose job board we began to read differently between two snapshots is held out of that comparison: the monthly panel, the weekly signals, the "new this quarter" metros, the prime ecosystems, the fund rows, the three-month lists (about to raise, about to build, runway stress) and the hiring-before-raising study. The days and the companies are listed in `reading_changes.json`. The first entries are 28 December 2026, when 34 companies' board rows were corrected, added or removed, and the Workday reader was repaired (until then a Workday board could come back cut short and be taken for the whole board).
- **Why.** The v1.2.1 note expected the board-change guard to catch a re-found board. It only catches a move between 3 roles or fewer and 20 or more. After 28 December the nowcast listed Axiom Space as the fastest expansion (40 → 235 roles) when all that had changed was that its whole board was read, and seven of that week's signals came from boards that were newly read or newly corrected. With the guard the December nowcast reads 51.4, not 51.8, and open roles on the panel are up 0.3% on the month, not 1.6%. Four fund rows each lose one company whose reading changed: Seraphim Space reads 70.0, not 75.0; Prime Movers Lab 65.0, not 68.2; 8090 Industries 50.0, not 52.6; Silent Ventures 44.2, not 46.3.
- **Factory-coming signal and the about-to-build list.** A senior manufacturing hire counts only for a company that was on the feed the period before (the week before for the signal; for a rise seen last month, the month before that). A board read for the first time is not a new hire.
- No printed month is restated. The guard changes only comparisons that span a listed day; the first such month, December 2026, had not had its first print.
- Known and left as printed: October and November 2026 include Workday companies whose boards were at times cut short. November's movers list Axiom Space at 144 → 40 roles, which was a cut-short read.

## v1.2.1 — 15 October 2026 (coverage, no method change)
- **Board registry.** The hard-coded board lists in `fetch_jobs.py` (198 boards, 114 of them dead 404s after companies changed ATS) are replaced by `data/pulse/job_boards.json`, one source of truth shared by the fetcher and discovery. Every entry carries the company name as data.js spells it, the platform, the slug, the date it last returned jobs and how it was found.
- **Verification before use.** A board is accepted when it is linked or embedded on the company's own careers page, or when the board itself names the company (organisation field, posting text or domain) and, for one-word matches, lists postings where the company is. Three boards that had been feeding the page under the wrong name (Govini→Air is a rebrand and stays; Newspace Research→Sonja Inc. and Thea Energy→Laboratoires Théa are not) are now rejected with the reason logged.
- **Eleven more platforms** fetched through keyless public endpoints: SmartRecruiters, Workday, Recruitee, Personio, Breezy, Pinpoint, Teamtailor, JazzHR and iCIMS join Greenhouse, Lever, Ashby, Workable, Rippling and BambooHR. Discovery now reads script embeds, iframes and JSON-LD JobPosting markup, follows the careers link from the homepage nav, includes public companies and re-checks companies whose board returns nothing.
- Pulse panels are unaffected until the next monthly compute; the board-change guard will flag any company whose count jumps because its board was re-found.

## v1.2 — 28 September 2026 (pre-publication audit)
- **US-only universe.** The Pulse describes the *American* build-out, but the database holds 364 non-US companies and several (Halter, ICEYE, Destinus, Isar Aerospace, The Exploration Company, Humanoid) were on the hiring panel. The universe is now private · active · **US-headquartered** · in-lane. Every month is recomputed and the revisions are logged.
- **Dedupe by posting id**, not by (company, title, location): a company hiring five technicians in one plant now counts five. Effect ≈0.5% of postings.
- **Board-change guard extended to the three-month lists** in the intelligence layer: a fall from ≥20 to ≤3 over three months is listed as a board check, never as runway stress.
- Revision reasons now state the method versions compared and what changed.
- A `verification` line ships inside every intel file: lists are signals; "none on record" means our feeds hold no dated round; verify each name before external use.

## v1.1 — 26 September 2026
- **Title taxonomy v1.1** (`scripts/pulse_taxonomy.py`): five classes — software, manufacturing, commercial, hardware, other — one classifier shared by every Pulse script. **Atoms/bits is now (manufacturing + hardware-engineering titles) ÷ software titles.** v1.0 counted only production and technician titles as "atoms" and left 62% of titles unclassified; v1.1 classifies 84%.
- **Board-change guard:** a company whose count collapses from ≥20 roles to ≤3 (or jumps the reverse way) is excluded from that month's panel and listed in `board_checks_<month>.json` until a human confirms it as a real contraction in `board_checks_confirmed.json`. Prevents a feed failure from printing as a layoff.
- **Bootstrap 90% interval** on the hiring diffusion (2,000 resamples of the panel), printed beside the number.
- **Breadth split** published: share up / flat / down, ISM-style.
- **Panel composition** published each month: by bucket, funding stage, founding year and state.
- **Revisions log** (`revisions.json`): any month whose recomputed diffusion differs from its first print is recorded with the reason.
- Rippling and BambooHR job boards added to the jobs feed (272 and 17 discovered boards respectively).

## v1.0 — 25 September 2026
- First build. Hiring diffusion on a constant panel from month-end git snapshots of the job-board feed (Greenhouse, Lever, Ashby, Workable); ±10% or ±3 roles; postings older than 365 days treated as ghosts; dedupe on (company, title, location).
- Capital events merged from the deals feed, SEC Form D, VC portfolio first-funded dates and company announcements; federal awards from USAspending; covered-panel breadth (+3 months / −12 months).
- Milestones and footprint from confirmed manual files; unconfirmed extractions to a review queue.
- Company Pulse scores, factory-coming flags, roles by state, cohort mortality, first prints kept.
- Backfill April–September 2026.
