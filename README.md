# Snow Day

When a storm closes a radiotherapy clinic, Snow Day shares out the few catch-up appointments so that fewer cancer treatments run too long.

**Try it:** https://theerawitdev.github.io/snow-day/

![The planner after a two-day closure. White bands cover Thursday and Friday, orange dots are catch-up visits.](cover.png)

## The problem

Radiotherapy is given in many small treatments, one each weekday. A missed day usually goes on the end, so the course takes longer. For some fast-growing cancers a longer course lowers the chance of controlling the tumour.

- At one US centre, patients came to 93.9% of planned visits on normal days and 77.8% on days with severe winter weather ([Fekrmandi et al., 2024](https://doi.org/10.1016/j.adro.2024.101491), 15,010 visits).
- The Royal College of Radiologists asks clinics to keep the extension to two days or less for at least 95% of patients treated to cure ([RCR, 2019](https://www.rcr.ac.uk/media/z5jgmrhd/rcr-publications_the-timely-delivery-of-radical-radiotherapy-guidelines-for-the-management-of-unscheduled-treatment-interruptions-4th-edition_january-2019.pdf), pages 12 and 13).

After a closure a clinic may open on Saturday, or treat some people twice in a day. There are rarely enough places for everyone. Two people who missed the same two days can end up two days late or four, depending on where their last treatment falls against the weekend.

## What it does

1. Choose the days the clinic was closed and how many extra places it can offer.
2. See every patient's course as a row, with the planned last day marked.
3. Compare doing nothing, first to call, and Snow Day's plan.
4. Open a patient to see their calendar and the reason. A clinician can change their group or what they can manage, and the plan updates.
5. Copy the call list.

You can paste a list of your own, using codes instead of names. Nothing leaves the page.

## Does it work?

`experiment/run.mjs` makes up 1,000 clinics with 70 patients each, closes them for one or two days, and offers every method the same extra places. The settings were fixed before the run.

| Method | Fast-growing cancers over the limit | All patients over the limit |
|---|---|---|
| Do nothing | 10.96 | 18.8 |
| First to call | 4.64 | 10.0 |
| Fast-growing cancers first | 3.93 | 10.2 |
| Careful planner | 2.65 | 8.7 |
| **Snow Day** | **2.62** | **6.5** |

These are averages per clinic. Snow Day had fewer patients over the limit than first to call in 815 clinics and the same number in 185. A careful planner, who takes fast-growing cancers first, then whoever is over the limit, then whoever finishes soonest, does almost as well for the fast-growing cancers. The gain over that planner is mostly in the other groups. Snow Day also fills more of the places on offer, 47 against 42 for first to call.

The patient mix is an assumption, not clinic data.

## How it works

`web/engine.js` works out the last day of every course and solves a mixed-integer programme with [HiGHS](https://highs.dev) in the browser. It solves four times, and each step keeps the result of the one before:

1. fewest patients with fast-growing cancers over the limit
2. fewest with slower-growing cancers
3. fewest patients treated for relief of symptoms
4. fewest added days

The rules for a second visit follow the guideline: not when a treatment is above 2.2 Gy (page 17), and not on two days in a row (page 27).

## Tests

```
node test/test.mjs
```

- The first three worked examples in the guideline's appendix come out as printed.
- On 300 small clinics the solver gives the same score as trying every possible plan.
- On 60 full clinics every plan respects the places and the second-visit rules, and no simple rule beats it.

No packages to install. To run the page, serve the `web` folder, for example `python -m http.server --directory web`.

## What it can't do

- It has not been used in a clinic, and no clinician has reviewed it.
- It plans dates only and does not calculate dose. If a course still runs over the limit, a clinician and a physicist need to look at it.
- It does not fit SABR, internal radiotherapy, or treatments given less than daily.
- It knows nothing about staff, transport, side effects or public holidays.
- The guideline is from the UK. A clinic's own protocol comes first.

## AI use

Built by Theerawit Waithayawan with help from Claude Code (Anthropic), which did much of the research, code, tests and writing. The face and voice in the video are Theerawit's own; the background was removed and the sound was cleaned with software.

## Licences

Code: MIT. HiGHS and the Overpass font keep their own licences, in `web/vendor`.
