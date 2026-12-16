# Designing the real window: plan

The window on Home is approved as a flat wireframe ([home/home-v2.html](../home/home-v2.html)). This plan is for designing how the real one looks and moves: a round wooden frame, lead between the panes, glass you can see is glass, and rain that runs and sticks on the glass. It has to be done and approved before Home is built.

The layout is already fixed and does not change here: 107 panes in the outer ring running clockwise from the top, nine petals sized by their category, the centre plate, the sky behind the clear panes, and what colours in when.

## How we work

Every step ends with your decision. Nothing moves to the next step until you say it's approved.

1. I make mockups or examples for the step: usually 3 to 5, each with a one-line purpose saying what it's trying.
2. You look at them in a browser and tell me what works, what doesn't, and what to combine.
3. I remake until you approve.
4. I write the decision into [design/README.md](../README.md) under the window, so the next step builds on settled ground.

Small differences (a colour, a thickness, the amount of rain) go on toggles and sliders beside one window rather than in separate mockups, so you can try them yourself. I ask before making extra alternatives you didn't ask for.

All mockups live in `design/window/` and open directly in a browser.

### The test bench

The first thing I build is one page that every later mockup plugs into. Beside the window it has controls for:

- **Progress:** new, a few questions, half, one category complete, all bronze, mixed, all silver, all gold.
- **Time of day:** dawn, day, dusk, night, plus a slider to scrub through the day.
- **Weather:** sun, cloud, grey, rain.
- **Season:** spring, summer, autumn, winter.
- **Size:** 300px (Home), 230px (the window's page), 200px (share card), and a small size to check it still reads.
- **Background:** the app's off-white page, and dark, for the share image.

This means you can check any idea against every state of the window, not just the one I happened to draw.

## Before the first mockup: a short conversation

A few questions shape everything after, so we settle them first:

- **Colour.** The other mockups were greyscale. The window can't be judged without real wood, lead and glass colours, so I propose these mockups use full colour. Is that right?
- **How real.** From illustrated (clean shapes, like a good children's book) through painterly to close to a photograph. This decides most of the work.
- **References.** Any real windows, photos or apps you have in mind. If you have none, I bring a board of examples (step 1).
- **Where it must look its best.** Probably Home at 300px, but the share image may matter as much, since it's what other people see.

### Answers

- **Colour:** full colour.
- **How real:** show examples of every level, from illustrated to close to a photograph, before choosing.
- **References:** none to start with. Find real examples and share links before making anything.
- **Where it must look its best:** Home and the share image both.

## Steps

### 1. Look and feel

**I make:** a board of reference examples (real rose windows, wooden round windows, rain on glass, stained glass at night) and 3 to 5 quick sketches of the whole window in different styles, all at Home size.

**You decide:** the overall style, which carries through every later step.

### 2. Frame and lead

**I make:** the wooden frame (wood type, thickness, grain, how the light catches it) and the lead between panes (thickness, colour, how the joints look), on clear glass only so nothing distracts.

**You decide:** the frame and the lead.

### 3. Glass

**I make:** clear glass that reads as glass (reflections, slight unevenness, a faint edge where it meets the lead), then the coloured glass for bronze, silver and gold panes and petals. Bronze, silver and gold are metal colours; glass has to suggest them, so this step needs examples side by side on the test bench.

**You decide:** clear glass, and the three medal glasses. Check that the three can be told apart at a glance and at the small size.

### 4. Sky, time of day and weather

**I make:** the sky behind the clear panes for each time of day and weather, and how the glass darkens at night. The approved Home notes say the mockup's weather is not right yet, so this redoes it.

**You decide:** each time of day and each weather. The test bench's day slider is for this step.

### 5. Rain on the glass

**I make:** rain that runs and sticks as it does in life: drops landing, sitting, joining, running down in trails, and how it behaves on the lead and frame. This is the hardest part to get right, so I make working examples in two or three different ways of drawing it on a phone, and say for each how smooth it runs and how much battery it is likely to use.

**You decide:** how the rain looks, and which way of drawing it the app uses. Also whether there is anything when the phone is set to reduce motion (for example, still drops and no running).

### 6. The centre coins (approved)

The centre is clear glass until every question has a medal, then a coin of the lowest medal. The coin is a plain metal disc with a rounded edge and no rim, with a Reformation symbol struck across its face in low relief: bronze has the open Bible, seen from a diagonal with lines of text on its pages; silver has the dove, traced from Bernini's Holy Spirit window in St Peter's; gold has the burning bush. The approved mockup is [coins.html](coins.html); the artwork, its sources and licences are in [art/](art/README.md). Before it is final, the traced dove is redrawn as clean vector shapes.

### 7. Movement

**I make:** each moment the window moves:

- A pane colouring in when a question gets its first medal, and changing when the medal goes up.
- A petal colouring in when its category is complete.
- The centre plate appearing.
- Tapping the window: spinning towards you and fading into the window's page, and back.
- On the window's page: spinning a petal to the top, and ▶ playing your history.

**You decide:** each movement, its speed and feel.

### 8. Sizes and the share image

**I make:** the window at every size it's used, and the share card as the image someone would receive.

**You decide:** what changes at small sizes (for example, thinner lead, no rain), and the share image.

### 9. All together

**I make:** a new Home mockup and window's page mockup with the real window in place, so you see it in context.

**You decide:** final approval. I then write the full description of the window into [design/README.md](../README.md) for whoever builds it, including how the rain is drawn, and update [docs/roadmap.md](../../docs/roadmap.md).

## Not part of this

- Building it in the app. That happens when Home is built.
- Changing the layout or the rules for what colours in. Those are approved.
- Real weather or asking for location. The weather stays picked at random by season.
- The Sky setting on the Settings page beyond what the window needs to show.
