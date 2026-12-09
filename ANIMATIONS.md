# Animation guide

Motion matching the reference video:

- **Boot loader:** dotted-circle spinner with pulsing orange core, `BOOTING AGENTS 00/12 → 12/12` counter, then the panel slides up to reveal the hero.
- **Hero entrance:** giant gradient `PORTFOLIO` type rises, portrait fades up, name/role/bio/stats stagger in.
- **Colourful agent cursors:** each cursor (white arrow + coloured label pill) glides smoothly point-to-point with arrive-easing, clicks with a ripple + label pop when it reaches a spot (often changing its label: Typing → Building → Shipping…), pauses, then glides on. The bottom-centre **AGENTS ON/OFF** widget toggles them.
- **One-drag reveal, manual scroll only (the core behaviour):** the page **never auto-scrolls**. When the visitor scrolls and the scroll settles, the nearest agent cursor rushes to the newly revealed element's top-left corner, starts a *tiny* selection box there, and **drags it open to the bottom-right in one fast motion** — the element is clipped to the growing box, so the whole element is revealed by that single drag, while inspector agents gather on it. Sections entering the viewport trigger their drag **immediately and in parallel** (up to 4 boxes/leads at once; drags are document-anchored so they finish while you scroll), so projects appear on first try. One drag per element keeps it quick and lag-free, and drag-revealed sections are **gated** (the scroll observer skips them) so they stay hidden until their drag — nothing shows before the cursor reveals it. The hero gets the same drag-reveal on load (copy → portrait → stats, no scrolling). Safety sweep: gated sections scrolled past above the viewport are shown instantly, so nothing can ever stay invisible. Lag fixes: no backdrop-blur, no per-frame blur filters, cached cursor visibility, transform-only glow, and the loop polls slowly while agents are OFF. Scrolling again (down or up) triggers the same one-drag reveal for the next element that comes into view.
- **Performance:** one single rAF loop drives gliding + drag box/clip updates; cursor visibility is cached (no `getComputedStyle` in the loop); no per-frame filter/blur writes; transforms only. Pause the loop automatically when the tab is hidden.
- **Scroll:** top progress line, sections reveal with a blur-to-sharp fade-up, track-record number (`04.`) counts up, project cards lift with a light sweep.
- **Stack marquee:** infinite horizontal loop of the tech stack.
- **Accessibility:** `prefers-reduced-motion` disables the loader, float, marquee and reveals.

Edit timing in `script.js` (boot counter interval, cursor glide speed/pause) and effects in `style.css` (search `bootDot`, `cursorRipple`, `marquee`, `fadeUp`).
