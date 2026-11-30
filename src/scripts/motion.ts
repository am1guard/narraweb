// One small script for the page's motion (about 1.5 KB): sequences and Narra's lines play
// once when they come into view, looping animations pause off screen, and browsers without
// scroll-driven animations get the same rise-in through an IntersectionObserver.
// With Reduce Motion nothing is hidden and nothing types; loops are already off in CSS.

const root = document.documentElement;
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function once(selector: string, threshold: number, onEnter: (el: HTMLElement) => void, rootMargin = "0px 0px -8% 0px") {
  const items = document.querySelectorAll<HTMLElement>(selector);
  if (!items.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        io.unobserve(entry.target);
        onEnter(entry.target as HTMLElement);
      }
    },
    { threshold, rootMargin },
  );
  items.forEach((el) => io.observe(el));
}

// Looping animations run only while their section is on screen.
const loops = document.querySelectorAll<HTMLElement>("[data-loop]");
if (loops.length) {
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.classList.toggle("is-offscreen", !entry.isIntersecting);
  });
  loops.forEach((el) => io.observe(el));
}

if (!reduce) {
  // Rise-in fallback where animation-timeline: view() isn't supported.
  if (!CSS.supports("animation-timeline: view()")) {
    once("[data-rise], [data-pop]", 0.15, (el) => el.classList.add("is-in"));
  }

  // One-time sequences (timeline, in-game scene, Files path, chips, save cards, ...).
  // Starts as soon as a sliver shows, so a box is never seen empty while waiting to play.
  once("[data-seq]", 0.12, (el) => el.classList.add("is-in"), "0px");

  // Narra's lines in the chapters type themselves out the first time they're read.
  // The full text stays in the DOM (screen readers read it); the typed copy is aria-hidden.
  // A box must never look empty or broken while scrolling, so typing starts the moment the
  // box shows (no delay), never takes longer than TYPE_MAX ms however long the line, and
  // the whole line appears at once when the reader scrolls quickly or the box leaves view.
  root.classList.add("type-ready");
  const lang = root.lang;
  const segmenter = "Segmenter" in Intl ? new Intl.Segmenter(lang, { granularity: "grapheme" }) : null;
  const speed = /^(ja|ko|zh)/.test(lang) ? 45 : 22;
  const TYPE_MAX = 1100;
  const FAST_SCROLL = 1.6; // px per ms
  const typing = new Set<() => void>();

  // Fast scrolling finishes every line still typing.
  let lastY = window.scrollY;
  let lastT = performance.now();
  window.addEventListener(
    "scroll",
    () => {
      const now = performance.now();
      const v = Math.abs(window.scrollY - lastY) / Math.max(now - lastT, 1);
      lastY = window.scrollY;
      lastT = now;
      if (v > FAST_SCROLL && typing.size) for (const done of [...typing]) done();
    },
    { passive: true },
  );

  // A line that scrolls out of view while typing is finished, so it's whole when seen again.
  const leave = new IntersectionObserver((entries) => {
    for (const entry of entries) if (!entry.isIntersecting) (entry.target as HTMLElement & { finishTyping?: () => void }).finishTyping?.();
  });

  const reveal = (box: HTMLElement) => box.classList.add("is-typed");
  // Entering already scrolled past (a link to a later chapter, a reload mid-page): no typing.
  const alreadyRead = (box: HTMLElement) => box.getBoundingClientRect().bottom < 0;

  once(".say[data-type]", 0, (box) => {
    const full = box.querySelector(".say-full")?.textContent ?? "";
    const out = box.querySelector<HTMLElement>(".say-typed");
    if (!out || alreadyRead(box)) return reveal(box);
    const parts = segmenter ? Array.from(segmenter.segment(full), (s) => s.segment) : Array.from(full);
    // Several graphemes per tick on long lines, so the whole line takes at most TYPE_MAX.
    const ticks = Math.min(parts.length, Math.ceil(TYPE_MAX / speed));
    const perTick = Math.ceil(parts.length / ticks);
    let shown = 0;
    let timer = 0;
    const done = () => {
      window.clearTimeout(timer);
      typing.delete(done);
      leave.unobserve(box);
      box.classList.remove("is-typing");
      reveal(box);
      out.textContent = "";
    };
    (box as HTMLElement & { finishTyping?: () => void }).finishTyping = done;
    typing.add(done);
    leave.observe(box);
    box.classList.add("is-typing");
    box.addEventListener("click", done, { once: true });
    const step = () => {
      shown = Math.min(parts.length, shown + perTick);
      out.textContent = parts.slice(0, shown).join("");
      if (shown < parts.length) timer = window.setTimeout(step, speed);
      else done();
    };
    step();
  }, "0px");
}
