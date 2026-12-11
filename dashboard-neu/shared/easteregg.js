/** Easter egg in the header: click the logo and its car drives off along the header bar
 *  and crashes into the calendar button (period picker); after a moment it is back in the logo.
 *
 *  The logo (assets/favicon.svg) is inlined, so its parts can be moved one by one:
 *    car          = Group_8 (body, wheels, windows, roof light) + Line_20/21/23 (speed lines)
 *    Germany      = Line_7, Line_40, Line_42 (stays in the logo)
 *  For the ride the car groups move into a fixed layer above the page (same viewBox, same place on screen),
 *  so the car is not clipped by the small logo; afterwards they go back to exactly where they were.
 *  Web Animations API only, no D3. Clicks during the ride are ignored. */

const NS = 'http://www.w3.org/2000/svg';
const CAR_PARTS = ['Group_8', 'Line_20', 'Line_21', 'Line_23'];
const PREFIX = 'logo-'; // ids of the inlined SVG get a prefix, so they cannot clash with ids of the page

/** Logo element for the header (inline SVG, loaded once). Falls back to a plain image if loading fails. */
export function createLogo(src = 'assets/favicon.svg') {
  const logo = document.createElement('span');
  logo.className = 'header-logo';
  logo.setAttribute('aria-hidden', 'true');
  fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(text => {
    logo.innerHTML = text;
    const svg = logo.querySelector('svg');
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.querySelectorAll('[id]').forEach(el => { el.id = PREFIX + el.id; });
    svg.querySelectorAll('title').forEach(t => t.remove()); // no tooltips "Canvas 1" / "Layer 1"
  }).catch(() => {
    logo.innerHTML = `<img src="${src}" alt="">`;
  });
  logo.addEventListener('click', () => drive(logo));
  return logo;
}

let running = false;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function drive(logo) {
  const svg = logo.querySelector('svg'), target = document.getElementById('period-label');
  if (running || !svg || !target) return;
  const parts = CAR_PARTS.map(id => svg.getElementById(PREFIX + id)).filter(Boolean);
  if (!parts.length) return;
  running = true;

  // Fixed layer exactly over the logo, with the same coordinate system; the car parts move into it.
  const box = svg.getBoundingClientRect();
  const layer = document.createElementNS(NS, 'svg');
  layer.setAttribute('viewBox', svg.getAttribute('viewBox'));
  layer.setAttribute('class', 'logo-car-layer');
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, {left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`});
  // keep the inherited drawing attributes of the logo (fill none, stroke widths are on the parts themselves)
  const car = document.createElementNS(NS, 'g');
  car.setAttribute('fill', 'none');
  layer.append(car);
  const homes = parts.map(part => ({part, parent: part.parentNode, next: part.nextSibling}));
  car.append(...parts);
  document.body.append(layer);

  try {
    // Distance: front of the car to the left edge of the calendar button.
    const carBox = car.getBoundingClientRect(), targetBox = target.getBoundingClientRect();
    const dx = Math.max(0, targetBox.left - carBox.right - 1);
    // Pivot for the crash: front bottom of the car (the rear lifts up on impact).
    layer.style.transformOrigin = `${carBox.right - box.left}px ${carBox.bottom - box.top}px`;

    // 1. drive off: slow start, faster and faster; the letters of the page title hop as the car passes
    const ride = layer.animate([{transform: 'translateX(0)'}, {transform: `translateX(${dx}px)`}],
      {duration: 700 + dx * .9, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards'});
    const restoreTitle = hopLetters(logo.parentNode, logo, car, ride);
    try { await ride.finished; } finally { restoreTitle(); }

    // 2. crash: car bounces back with the rear up, the calendar button shakes, a small burst at the contact point
    const crash = layer.animate([
      {transform: `translateX(${dx}px) rotate(0deg)`},
      {transform: `translateX(${dx - 10}px) rotate(14deg)`, offset: .35},
      {transform: `translateX(${dx - 16}px) rotate(-3deg)`, offset: .7},
      {transform: `translateX(${dx - 16}px) rotate(0deg)`}
    ], {duration: 520, easing: 'ease-out', fill: 'forwards'});
    target.animate([
      {transform: 'translateX(0)'}, {transform: 'translateX(5px) rotate(1.5deg)'}, {transform: 'translateX(-4px) rotate(-1deg)'},
      {transform: 'translateX(3px)'}, {transform: 'translateX(-1px)'}, {transform: 'translateX(0)'}
    ], {duration: 450, easing: 'ease-out'});
    burst(targetBox.left, (carBox.top + carBox.bottom) / 2);
    await crash.finished;

    // 3. stand there a moment, fade out
    await wait(900);
    await layer.animate([{opacity: 1}, {opacity: 0}], {duration: 300, fill: 'forwards'}).finished;
  } finally {
    // 4. back into the logo, at exactly the old place, and fade in there
    for (const {part, parent, next} of homes) parent.insertBefore(part, next);
    layer.remove();
    parts.forEach(part => part.animate([{opacity: 0}, {opacity: 1}], {duration: 400, easing: 'ease-out'}));
    running = false;
  }
}

/** Splits the text next to the logo (page title) into single letters for the ride; each letter hops up
 *  once the front of the car reaches its middle (car position measured every frame, so it follows the easing).
 *  Returns a function that puts the original text nodes back (same nodes, so app.js keeps its reference). */
function hopLetters(title, logo, car, ride) {
  const texts = [...title.childNodes].filter(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
  const groups = texts.map(node => {
    const letters = [...node.data].map(ch => {
      const span = document.createElement('span');
      span.className = 'logo-letter';
      span.textContent = ch;
      return span;
    });
    const wrap = document.createElement('span');
    wrap.append(...letters);
    node.replaceWith(wrap);
    return {node, wrap, letters};
  });
  const waiting = groups.flatMap(g => g.letters).filter(span => span.textContent.trim())
    .map(span => {const r = span.getBoundingClientRect(); return {span, x: r.left + r.width / 2};});
  let frame = requestAnimationFrame(function tick() {
    const front = car.getBoundingClientRect().right;
    while (waiting.length && waiting[0].x <= front) {
      waiting.shift().span.animate([
        {transform: 'translateY(0)'}, {transform: 'translateY(-7px) rotate(-6deg)', offset: .35}, {transform: 'translateY(0)'}
      ], {duration: 380, easing: 'ease-out'});
    }
    if (waiting.length && ride.playState === 'running') frame = requestAnimationFrame(tick);
  });
  return () => {
    cancelAnimationFrame(frame);
    // give the last hops time to land before the plain text comes back
    setTimeout(() => groups.forEach(({node, wrap}) => wrap.replaceWith(node)), 400);
  };
}

/** Small star burst at (x, y) on screen: a few rays that grow and fade. */
function burst(x, y) {
  const size = 46, star = document.createElementNS(NS, 'svg');
  star.setAttribute('viewBox', '-23 -23 46 46');
  star.setAttribute('class', 'logo-crash-burst');
  star.setAttribute('aria-hidden', 'true');
  Object.assign(star.style, {left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px`});
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI + .2, r0 = 6, r1 = i % 2 ? 15 : 21;
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', (Math.cos(a) * r0).toFixed(1)); line.setAttribute('y1', (Math.sin(a) * r0).toFixed(1));
    line.setAttribute('x2', (Math.cos(a) * r1).toFixed(1)); line.setAttribute('y2', (Math.sin(a) * r1).toFixed(1));
    star.append(line);
  }
  document.body.append(star);
  star.animate([{transform: 'scale(.3)', opacity: 1}, {transform: 'scale(1)', opacity: 1, offset: .4}, {transform: 'scale(1.15)', opacity: 0}],
    {duration: 600, easing: 'ease-out', fill: 'forwards'}).finished.then(() => star.remove());
}
