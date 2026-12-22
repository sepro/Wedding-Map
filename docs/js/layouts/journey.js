import { groupByLocation } from '../data.js';
import { button, element, noteContent, unlocatedNote } from '../dom.js';
import { addPlane, createMap, prefersReducedMotion } from '../map.js';
import { createTooltip, zoomControls } from '../controls.js';

const START = 'Lutynia';
const STOP_ZOOM = 2.6;
const FLIGHT_MS = 1600;

/** Always flying to the closest unvisited place keeps the route from criss-crossing the globe. */
function planRoute(stops) {
  const start = stops.find(([first]) => first.place === START) ?? stops[0];
  const remaining = new Set(stops);
  const route = [];
  let current = start;
  while (current) {
    route.push(current);
    remaining.delete(current);
    const { lat, lon } = current[0].coordinates;
    current = d3.least(remaining, ([{ coordinates }]) => d3.geoDistance([lon, lat], [coordinates.lon, coordinates.lat]));
  }
  return route;
}

/** A plane that flies past all suggestions, one stop at a time. */
export function mountJourney(site, { suggestions, land }) {
  const route = planRoute(groupByLocation(suggestions));
  const stage = element('section', 'stage');
  const notes = element('div', 'journey-notes');
  notes.setAttribute('aria-live', 'polite');
  const progress = element('span', 'journey-progress');
  site.append(
    stage,
    element('section', 'journey-panel',
      button('journey-step', '‹ Back', () => goTo(current - 1), 'Previous stop'),
      element('div', 'journey-stop', notes, progress),
      button('journey-step', 'Next ›', () => goTo(current + 1), 'Next stop')),
  );

  const tooltip = createTooltip(stage);
  const map = createMap(stage, {
    suggestions, land, showCardFlight: false, onSelect: tooltip.show,
    onClear() { tooltip.hide(); map.highlight(route[current]); },
  });
  stage.append(
    element('header', 'atlas-title', element('h1', '', 'Around the world with our guests'),
      unlocatedNote(suggestions)),
    zoomControls(() => map),
  );

  const points = route.map(([first]) => map.project(first.coordinates));
  const legPath = ([x1, y1], [x2, y2]) => {
    const lift = Math.hypot(x2 - x1, y2 - y1) * 0.18;
    return `M${x1},${y1} Q${(x1 + x2) / 2},${(y1 + y2) / 2 - lift} ${x2},${y2}`;
  };
  const legs = map.overlay.selectAll('.leg').data(d3.pairs(points)).join('path')
    .attr('class', 'route leg').attr('d', ([from, to]) => legPath(from, to));
  const plane = addPlane(map.overlay);
  let current = 0;

  function fly(from, to) {
    const leg = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    leg.setAttribute('d', legPath(from, to));
    const length = leg.getTotalLength();
    const positionAt = (progressed) => {
      const here = leg.getPointAtLength(length * progressed);
      const before = leg.getPointAtLength(Math.max(0, length * progressed - 1));
      const angle = progressed ? Math.atan2(here.y - before.y, here.x - before.x) * 180 / Math.PI : 0;
      plane.moveTo([here.x, here.y], angle);
      map.drawHearts();
    };
    map.overlay.interrupt();
    if (prefersReducedMotion() || !length) positionAt(1);
    else map.overlay.transition().duration(FLIGHT_MS).tween('flight', () => positionAt);
  }

  function goTo(index) {
    const previous = points[current];
    current = (index + route.length) % route.length;
    tooltip.hide();
    legs.classed('flown', (_, legIndex) => legIndex < current);
    notes.replaceChildren(...route[current].map((note) => element('article', 'note', ...noteContent(note))));
    progress.textContent = `Stop ${current + 1} of ${route.length}`;
    map.highlight(route[current]);
    fly(previous, points[current]);
    map.flyTo(points[current], STOP_ZOOM, FLIGHT_MS);
  }

  const onKey = (event) => {
    if (event.key === 'ArrowRight') goTo(current + 1);
    if (event.key === 'ArrowLeft') goTo(current - 1);
  };
  addEventListener('keydown', onKey);
  goTo(0);
  return () => { removeEventListener('keydown', onKey); map.overlay.interrupt(); map.destroy(); };
}
