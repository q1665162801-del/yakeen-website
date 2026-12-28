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
