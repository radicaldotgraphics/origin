# AI-sop's Fables: type

One face in two cuts: **IM Fell English** (roman and italic) and **IM Fell
English SC** (small caps). Nothing else. Each style is a `font` shorthand
token in `aislop.css` (`:root`), so text gets one line: `font: var(--t-…)`.

| token        | cut            | size                     | line | use |
|--------------|----------------|--------------------------|------|-----|
| `--t-display`| roman          | 64 → 132px (12vw)        | 0.9  | The series wordmark "Fables". Once per screen, nowhere else. |
| `--t-title`  | roman          | 28 → 46px (3.8vw)        | 1.2  | Chapter title, each page's story text (both sentences: the second is appended to the first on Continue), the moral (in italic, as a quote). |
| `--t-lead`   | italic         | 19 → 24px (2.2vw)        | 1.4  | The series line under the wordmark. One sentence, never a paragraph. |
| `--t-body`   | roman          | 17px                     | 1.5  | The mask's answers, the moral's explanation, the ask field. |
| `--t-small`  | roman          | 14px                     | 1.4  | Suggested questions, the odds list. Supporting detail only. |
| `--t-label`  | small caps     | 14px, tracked 0.2em      | 1    | Every control and marker: buttons, nav, sound, chapter pill, page number, panel headings, the header lockup. |

Rules

1. Only these six. No new sizes; if something needs to stand out, change its
   colour (cream, cream-dim, gold), not its size.
2. Italic means a voice: the series line and quoted speech (the moral). Not for
   UI, not for emphasis in body copy (use gold for emphasis).
3. Every label is small caps at 14px with `--track-label` (0.2em). Underlines
   and pills that sit under a label inset their right edge by the same
   tracking so they centre on the word.
4. Colour by role: cream for what to read now, cream-dim for secondary text,
   gold for accents (the "&", emphasis, chapter pill, active controls).
5. One exception: "AI-sop's" above "Fables" is part of the wordmark and is
   the lead style set larger (24 → 36px) and gold.
6. The next-word guesses inside the hollow mask (canvas) use the label cut,
   IM Fell English SC, sized from the mask. They are machine text: no italic.
