import { animate, prefersReducedMotion } from './motion.js';

const PLANE =
  'M14,0 C14,-1.6 11,-2 8,-2 L4,-2 L-2,-13 L-4.5,-13 L-1.5,-2 L-8,-1.7 L-11,-5.5 L-13,-5.5 L-11.5,0 ' +
  'L-13,5.5 L-11,5.5 L-8,1.7 L-1.5,2 L-4.5,13 L-2,13 L4,2 L8,2 C11,2 14,1.6 14,0Z';
const FLIGHT_MS = 30000;
const REST_MS = 20000;
const FIRST_DEPARTURE_MS = 4000;
const ROUTE_DRAWING_MS = 2600;
// Share of the flight spent on taking off, and again on landing.
const RUNWAY = 0.08;
const HEADING_SAMPLES = 1200;
// The route has sharp corners in the heart, turning over a few samples keeps the plane from snapping round.
const TURN_SAMPLES = 9;

/**
 * The dotted route with a heart in the Atlantic that is printed on every card.
 * On the cards it runs from Ecuador to the plane, here it continues east around the world to form a closed loop.
 */
function routeThrough(projection) {
  const at = (lon, lat) => projection([lon, lat]).map((n) => n.toFixed(1)).join(',');
  const [parkingX, parkingY] = projection([26, 60]);
  const [approachX, approachY] = projection([-14, 54]);
  // Leaving in exactly the direction of arrival hides the seam. The S segments below do the same at their joints.
  const departure = [2 * parkingX - approachX, 2 * parkingY - approachY].map((n) => n.toFixed(1)).join(',');
  return [
    `M${at(26, 60)}`,
    `C${departure} ${at(110, 54)} ${at(113, 30)}`,
    `S${at(96, -20)} ${at(60, -34)}`,
    `S${at(-40, -51)} ${at(-78, -42)}`,
    `S${at(-94, -20)} ${at(-80, -6)}`,
    `C${at(-72, 2)} ${at(-64, 13)} ${at(-73, 13)}`,
    `C${at(-84, 12)} ${at(-70, -6)} ${at(-50, 0)}`,
    `C${at(-40, 3)} ${at(-34, 9)} ${at(-31, 16)}`,
    `C${at(-46, 17)} ${at(-58, 27)} ${at(-50, 34)}`,
    `C${at(-46, 38)} ${at(-40, 36)} ${at(-39, 31)}`,
    `C${at(-37, 39)} ${at(-26, 41)} ${at(-24, 33)}`,
    `C${at(-22, 27)} ${at(-27, 20)} ${at(-31, 16)}`,
    `C${at(-24, 25)} ${at(-10, 38)} ${at(-1, 33)}`,
    `C${at(5, 28)} ${at(-4, 22)} ${at(-9, 28)}`,
    `C${at(-15, 38)} ${at(-14, 54)} ${at(26, 60)}Z`,
  ].join(' ');
}

/** Heading in degrees for every sample along the route, without jumps from 180 to -180. */
function smoothHeadings(route, length) {
  const points = d3.range(HEADING_SAMPLES + 1).map((i) => route.getPointAtLength((length * i) / HEADING_SAMPLES));
  const headings = [];
  for (const [from, to] of d3.pairs(points)) {
    const heading = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
    const previous = headings.at(-1) ?? heading;
    headings.push(previous + ((((heading - previous) % 360) + 540) % 360) - 180);
  }
  // Each round adds full turns. Counting them lets the averaging continue across the seam of the loop.
  const count = headings.length;
  const turnPerRound = Math.round((headings.at(-1) - headings[0]) / 360) * 360;
  const headingAt = (i) => headings[(i + count) % count] + Math.floor(i / count) * turnPerRound;
  return headings.map((_, i) => d3.mean(d3.range(i - TURN_SAMPLES, i + TURN_SAMPLES + 1), headingAt));
}

/** Speeds up on take-off, cruises evenly and slows down for landing. */
function distanceFlown(time) {
  const cruiseSpeed = 1 / (1 - RUNWAY);
  if (time < RUNWAY) return (cruiseSpeed * time ** 2) / (2 * RUNWAY);
  if (time > 1 - RUNWAY) return 1 - (cruiseSpeed * (1 - time) ** 2) / (2 * RUNWAY);
  return cruiseSpeed * (time - RUNWAY / 2);
}

const altitudeAt = (time) => d3.easeSinInOut(Math.min(1, time / RUNWAY, (1 - time) / RUNWAY));

function drawItself(world, route) {
  const mask = world.append('mask').attr('id', 'route-reveal').attr('maskUnits', 'userSpaceOnUse')
    .attr('x', 0).attr('y', 0).attr('width', 1000).attr('height', 500);
  const reveal = mask.append('path').attr('d', route.attr('d')).attr('pathLength', 1)
    .attr('fill', 'none').attr('stroke', '#fff').attr('stroke-width', 8).attr('stroke-dasharray', 1);
  const drawing = animate(reveal.node(), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
    duration: ROUTE_DRAWING_MS, easing: 'ease-in-out',
  });
  if (!drawing) {
    mask.remove();
    return;
  }
  route.attr('mask', 'url(#route-reveal)');
  // A mask is redrawn on every zoom step, so it should not outlive the animation.
  drawing.onfinish = () => { route.attr('mask', null); mask.remove(); };
}

/** Draws the route and its plane, which flies a round now and then. onFly receives its position while airborne. */
export function createFlight(world, projection, { onFly }) {
  const route = world.append('path').attr('class', 'route').attr('d', routeThrough(projection));
  const shadow = world.append('path').attr('class', 'plane-shadow').attr('d', PLANE);
  const plane = world.append('path').attr('class', 'plane').attr('d', PLANE);
  const length = route.node().getTotalLength();
  const headings = smoothHeadings(route.node(), length);

  function place(time) {
    const distance = distanceFlown(time);
    const { x, y } = route.node().getPointAtLength(length * distance);
    const heading = headings[Math.min(headings.length - 1, Math.floor(distance * headings.length))];
    const altitude = altitudeAt(time);
    const pose = `rotate(${heading}) scale(${1.1 + altitude * 0.3})`;
    plane.attr('transform', `translate(${x},${y}) ${pose}`);
    shadow.attr('transform', `translate(${x + altitude * 5},${y + altitude * 9}) ${pose}`);
    return [x, y];
  }

  let flight = null;
  let departure = null;

  function scheduleDeparture(delay) {
    departure = d3.timeout(takeOff, delay);
  }
  function takeOff() {
    if (flight || prefersReducedMotion()) return;
    departure?.stop();
    flight = d3.timer((elapsed) => {
      const time = Math.min(1, elapsed / FLIGHT_MS);
      onFly(place(time));
      if (time < 1) return;
      flight.stop();
      flight = null;
      scheduleDeparture(REST_MS);
    });
  }

  place(0);
  drawItself(world, route);
  plane.on('click', (event) => { event.stopPropagation(); takeOff(); });
  scheduleDeparture(FIRST_DEPARTURE_MS);
}
