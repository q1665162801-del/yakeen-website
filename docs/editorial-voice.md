# Editorial voice — how a page has to read

This exists because the site was written to a template: the same ten sections, the same
sentence rhythm, numbers in every line, and no place, person or refusal anywhere. It passed
every audit and still read like a datasheet. This file is the standard every rewrite is
measured against, and `scripts/voice-audit.js` is how we check it.

Page language is English; the Arabic page is a rewrite, not a translation.

## Who is reading

A lighting designer, MEP consultant or fit-out contractor in Riyadh, Jeddah, Dubai or Doha.
They are standing on site or pricing a submittal at 11 pm. They are not looking for
"why lighting matters". They are asking: *will this fit my ceiling, and what goes wrong if
I specify it?*

Write to that person, in second person, with the confidence of someone who has stood in the
room.

## Three rules that carry most of the effect

1. **Name a place and a consequence.** Every page needs at least one real scene — city,
   room type, and what happened. Project names stay anonymous: "a jewellery store in Riyadh",
   "a hotel corridor in Doha with a 75 mm void".
2. **Refuse something.** Every page must say, in plain words, what this fixture is wrong for.
   A page that recommends everything recommends nothing.
3. **Two numbers per paragraph, maximum.** Keep the numbers that decide a purchase (lm, W,
   mm, CRI, IP). Cut the ones that only prove we measured something.

## Banned

Phrases — if any of these appear, the paragraph is rewritten, not patched:

> is the most flexible · are created equal · is the heart of · plays a crucial role ·
> plays a vital role · in the world of · when it comes to · whether you · in today's ·
> it is important to · delve · seamless · cutting-edge · state-of-the-art · elevate ·
> unlock · in the realm of · look no further · nestled · boasts · a testament to ·
> game-changer · revolutionize · leverage · comprehensive guide · wide range of ·
> we understand that · at the end of the day · rest assured

Structures:

- Three or more consecutive paragraphs opening with the same word (The / This / It / In).
- Four or more bullets in a row shaped "Term &mdash; explanation". Break the list or turn it
  into prose.
- Every `<h2>` being a noun phrase in a table of contents ("Optical systems", "CRI and color
  quality"). At least half the headings must be a judgement or a question: "Why the 24° optic
  beats a zoom for retail", "What a 75 mm void actually costs you".
- Every paragraph opening with a summary sentence and closing with a restatement of it.
- Empty scene-setting openers ("Track spotlights are the most flexible tool…").

## Required

- One scene per ~500 words, with a city and a room type.
- One explicit refusal per ~800 words (`won't`, `don't specify this`, `wrong choice when`,
  `skip it if`).
- Rhythm: at least one paragraph of six words or fewer; at least one sentence of 35 words or
  more. No two consecutive paragraphs of the same length.
- First person plural is allowed and wanted ("we stopped quoting this body for 4 m ceilings").
  It must never become a manufacturing claim — see the hard rules below.
- Numbers stay where they decide something. Replace process numbers with comparisons:
  "a stop dimmer than the 24°" rather than "0.87 relative intensity at 30°".

## Arabic is a rewrite

- Do not translate sentence by sentence. Keep the argument, rebuild the sentences.
- Length between 0.7× and 1.15× the English. A 1.0× match is a translation and reads like one.
- Keep standard numbers in Latin script: SASO 2902, IEC 60598, DALI-2. Never spell a standard
  number in Arabic letters.
- Idiom: write as an Arabic-speaking engineer would say it in a meeting, not as a translator
  would render an English sentence.

## Hard rules that override style

- No price, currency, MOQ, lead time or fixed warranty years.
- Yakeen is a specification-grade supplier, never a manufacturer. No "we manufacture",
  "our factory", "our facility", "in-house manufacturing". Say we engineer, specify, inspect.
- No invented measurements, certificates, projects or client names. If a scene is used, it is
  a real project type we have supplied, described without identifying the client.
- Photometric claims come from the platform table on the page; do not add new ones.

## The four principles that got us here — do not forget again

This section was added on 2026-12-29, after the first full rewrite pass shipped and the GSC
data came back. The rewrite did what it was told: the site reads better. But it broke CTR on
two of our biggest pages (0.7%–1.0% on pages ranking 8–9, where 3–5% is normal). Four mistakes
were made, each traceable to one of the four rules below. Treat this section as mandatory.

### 1. Title is not body copy. Two different jobs, two different rules.

Body copy is for a reader who already clicked. Title is for a stranger on a SERP deciding
whether to click at all. They obey opposite rules and must be written by two different passes.

- Body copy: human voice, scene, refusal, rhythm. Banned phrases apply here.
- Title: the search term first, intent second, the brand or number last. No commentary voice.

Banned titles (commentary voice, written from the reader's perspective):

> "A DIALux Calculation Is a Claim You Have to Defend"
> "Restaurant Lighting: Four Briefs in One Room"

Why these fail: the searcher typed "dialux calculation", not "thoughts on calculation
reports". The title looks like an essay, not an answer. CTR 0.7% on page position 9 is the
symptom.

Required title shape (search term first, intent second):

> "DIALux Calculation: Grid, Maintenance Factor, False Light at Review"
> "Restaurant and F&B Lighting Design: Scenes, Dimming, Lux by Zone"

Rule of thumb: if the title would work as the name of an opinion column, it is wrong.

### 2. Rewrite from data, not from intuition. Read GSC first.

Every rewrite starts with one question for the page: *what query brings us impressions, what
is our current position, what is our current CTR?*

- If position ≤ 12 and CTR < 2%: the page is already on page one. The job is to lift CTR.
  Do not touch the body. Rewrite the title and description only.
- If position > 20: the job is ranking. Rewrite the body, keep the search term visible in
  h1/h2.
- If impressions < 50 for the page overall: it is new content. Voice rules apply fully.

Do not rewrite a page on gut feeling. The data decides which of the three jobs this is.

### 3. GCC buyers, not English-language wanderers. US / IN / BR impressions are noise.

The site sells to lighting designers, MEP consultants and fit-out contractors in Riyadh,
Jeddah, Dubai, Doha, Kuwait, Muscat, Manama. Anyone searching from the US, India or Brazil
for a generic term like "architectural lighting" is a browsing teacher or a student, not a
procurement lead.

- Optimise the page for the buyer query: certification terms, supplier terms, region terms,
  contract-stage questions ("how long does it take", "what fails at SABER", "EU vs GCC
  compliance").
- Generic concept words ("architectural lighting", "interior design") are secondary. They
  bring impressions but no leads.
- A page ranking #30 for "architectural lighting" with 268 impressions and 0 clicks is not
  a win. A page ranking #8 for "hospitality lighting suppliers" with 20 impressions and 1
  click is a win.

CTR and ranking numbers are only meaningful when filtered to GCC. The 2026-12-28 GSC export
showed 1,727 impressions from the US against 682 from Saudi Arabia — that imbalance is
exactly what this principle is here to correct.

### 4. Procurement intent, not designer commentary.

GCC buyers are not looking for design essays. They are looking for the next number on a
submittal.

- Use their vocabulary: "supplier", "certification", "submittal", "datasheet", "test
  report", "SABER", "ESMA", "SASO", "MOIAT".
- Do not use designer commentary: "a claim you have to defend", "the mismatch is the whole
  argument", "four briefs in one room". That language fits a magazine essay, not a
  procurement document.
- When in doubt, write the page as if a consultant is defending the page to a quantity
  surveyor. Every paragraph should help them win the argument, not sound pretty.

## Before / after

Product short answer, now:

> YK-DL-075-10 is a fixed, deep-baffle COB downlight built on a Φ75 mm cutout, delivering
> 880–1,420 lm across 8, 10 and 12 W at CRI 90, with a 22 mm baffle that holds UGR below 19.

Rewritten:

> If your corridor ceiling only gives you 75 mm of void, this is the fixture. On hotel jobs
> here the Φ75 cutout is already what the ceiling detail is, so nobody has to change the
> drawing. 8–12 W puts the corridor at 100–150 lux, and the 22 mm baffle is why you don't see
> the source walking toward it. What it won't do is light a 60 m² majlis from four holes.

Blog opening, now:

> Track spotlights are the most flexible tool in a lighting designer's toolkit. Unlike
> downlights, which are fixed in position and aim, track spotlights can be moved…

Rewritten:

> A retail floor is redesigned every eighteen months. The track above it usually isn't. That
> mismatch is the whole argument for track: you re-aim eight heads on a Sunday night instead
> of opening the ceiling. The catch is that a cheap track head gives you a beam with a hot
> centre and a green edge, and on a stone display you will see both.

FAQ answer, now:

> Yes. DALI-2 track fixtures can be addressed individually so each aiming point has its own
> dimming level and scene membership.

Rewritten:

> Yes, and it is the only reason we push DALI-2 on retail jobs. Each head gets its own address,
> so the window display runs at 15 % while the aisle stays at 80 %. On a 24-head run that is
> four scenes from one controller. If you only need the whole run dimmed together, 0-10V does
> the same job for less money — specify that instead.

## Checking the work

```
node scripts/voice-audit.js --only blog/<slug>.html
```

A page is done when its score drops by at least a third, no banned phrase is introduced, and
`npm run build && npm run gate` still pass. Score alone is not proof: read the page once,
out loud, before it ships.

### Do not lose the FAQ marker

`build/jsonld.js` finds a page's FAQ block by looking for a `<section class="…faq…">`, a
`.section-label` that says FAQ, or a heading that contains "FAQ", "Frequently asked" or
"الأسئلة الشائعة". A rewritten heading like "Questions that come back at submittal" looks
better and silently drops the FAQPage schema — the page then ships with either no questions
structured or, worse, a canned set from `faq: true` that does not match the page.

Rewrite the back half of the heading, keep the marker:

- `Frequently asked: what comes back at submittal`
- `Frequently asked, before the first mock-up`
- `الأسئلة الشائعة: ما يعود في كل تقديم`

`npm run gate` catches the mismatch, so run it before believing any rewrite is finished.
