import { destinationOf } from './data.js';

const WIDTH = 1000;
const HEIGHT = 500;
const MAX_ZOOM = 14;
// Hearts closer together than this (in screen pixels) are hard to hit separately.
const MERGE_DISTANCE = 24;
// Keeps the parked plane visible above the heart it has reached.
const PLANE_CLEARANCE = 38;
const COMFORTABLE_TARGET_RADIUS = 20;
const HEART = 'M0,8 C-13,-1 -9,-11 -4,-10 C-1.5,-9.6 0,-7 0,-5.5 C0,-7 1.5,-9.6 4,-10 C9,-11 13,-1 0,8Z';
const PLANE =
  'M14,0 C14,-1.6 11,-2 8,-2 L4,-2 L-2,-13 L-4.5,-13 L-1.5,-2 L-8,-1.7 L-11,-5.5 L-13,-5.5 L-11.5,0 ' +
  'L-13,5.5 L-11,5.5 L-8,1.7 L-1.5,2 L-4.5,13 L-2,13 L4,2 L8,2 C11,2 14,1.6 14,0Z';

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let mapCount = 0;

/**
 * Draws the world with a heart per destination.
 * onSelect receives the suggestions under a heart plus the heart's node, onClear fires when the pointer leaves.
 */
export function createMap(container, { suggestions, land, onSelect, onClear = () => {}, showCardFlight = true }) {
  const projection = d3.geoNaturalEarth1().fitExtent([[12, 12], [WIDTH - 12, HEIGHT - 12]], land);
  const project = ({ lat, lon }) => projection([lon, lat]);
  const places = suggestions
    .filter(({ coordinates }) => coordinates)
    .map((suggestion) => ({ suggestion, point: project(suggestion.coordinates) }));

  const svg = d3.select(container).append('svg')
    .attr('class', 'world').attr('viewBox', `0 0 ${WIDTH} ${HEIGHT}`)
    .attr('role', 'group').attr('aria-label', 'World map with honeymoon suggestions');

  const goldId = `land-gold-${(mapCount += 1)}`;
  const gradient = svg.append('defs').append('linearGradient')
    .attr('id', goldId).attr('gradientUnits', 'userSpaceOnUse').attr('x1', 150).attr('x2', 850);
  gradient.append('stop').attr('class', 'land-west').attr('offset', '15%');
  gradient.append('stop').attr('class', 'land-east').attr('offset', '75%');

  const world = svg.append('g');
  world.append('path').attr('class', 'land').attr('fill', `url(#${goldId})`).attr('d', d3.geoPath(projection)(land));
  if (showCardFlight) drawCardFlight(world, projection);
  const overlay = world.append('g');
  const heartLayer = world.append('g');

  let transform = d3.zoomIdentity;
  let selectedIds = new Set();
  let hearts = heartLayer.selectAll('g');

  const pixelsPerUnit = () => (svg.node().getScreenCTM()?.a || 1) * transform.k;

  function mergeNearby() {
    const clusters = [];
    const distance = MERGE_DISTANCE / pixelsPerUnit();
    for (const { suggestion, point } of places) {
      const near = clusters.find((cluster) => Math.hypot(cluster.x - point[0], cluster.y - point[1]) < distance);
      if (near) {
        near.members.push(suggestion);
        near.points.push(point);
        near.x = d3.mean(near.points, (p) => p[0]);
        near.y = d3.mean(near.points, (p) => p[1]);
      } else {
        clusters.push({ x: point[0], y: point[1], members: [suggestion], points: [point] });
      }
    }
    // Invisible tap areas stop halfway to the next heart, so neighbours never block each other.
    for (const cluster of clusters) {
      const others = clusters.filter((other) => other !== cluster);
      const nearest = d3.min(others, (other) => Math.hypot(other.x - cluster.x, other.y - cluster.y)) ?? Infinity;
      cluster.targetRadius = Math.min(COMFORTABLE_TARGET_RADIUS, nearest * pixelsPerUnit() / 2);
    }
    return clusters;
  }

  const heartScale = ({ members }) => (members.length > 1 ? 1.45 : 1.1);

  const canSplit = ({ points }) =>
    points.some((p) => Math.hypot(p[0] - points[0][0], p[1] - points[0][1]) > 0.5) && transform.k < MAX_ZOOM;

  function drawHearts() {
    const unit = 1 / pixelsPerUnit();
    hearts = heartLayer.selectAll('g.heart')
      .data(mergeNearby(), (cluster) => cluster.members.map(({ id }) => id).join('-'))
      .join((enter) => {
        const heart = enter.append('g').attr('class', 'heart').attr('tabindex', 0).attr('role', 'button')
          .attr('aria-label', ({ members }) => [...new Set(members.map(destinationOf))].join('; '));
        heart.append('circle').attr('class', 'heart-target');
        heart.append('path').attr('d', HEART);
        heart.filter(({ members }) => members.length > 1)
          .append('text').attr('y', 1.5).text(({ members }) => members.length);
        return heart
          .on('pointerenter', (event, cluster) => event.pointerType === 'mouse' && select(cluster, event.currentTarget))
          .on('pointerleave', (event) => event.pointerType === 'mouse' && onClear())
          .on('focus', (event, cluster) => event.currentTarget.matches(':focus-visible') && select(cluster, event.currentTarget))
          .on('blur', () => onClear())
          .on('click', activate)
          .on('keydown', (event, cluster) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            activate(event, cluster);
          });
      })
      .attr('transform', (cluster) => `translate(${cluster.x},${cluster.y}) scale(${unit * heartScale(cluster)})`);
    hearts.select('.heart-target').attr('r', (cluster) => cluster.targetRadius / heartScale(cluster));
    overlay.selectAll('.constant-size').attr('transform', function keepSize() {
      return `${this.dataset.at} scale(${unit})`;
    });
    markSelected();
  }

  const isSelected = ({ members }) => members.some(({ id }) => selectedIds.has(id));
  const markSelected = () => hearts.classed('selected', isSelected);

  function select(cluster, node) {
    highlight(cluster.members);
    onSelect(cluster.members, node, canSplit(cluster));
  }

  function activate(event, cluster) {
    event.stopPropagation();
    const alreadyOpen = cluster.members.every(({ id }) => selectedIds.has(id));
    // A first tap on a phone only reveals the notes, a second one zooms in.
    if (alreadyOpen && canSplit(cluster)) {
      onClear();
      flyTo([cluster.x, cluster.y], Math.min(MAX_ZOOM, transform.k * 3));
    } else {
      select(cluster, event.currentTarget);
    }
  }

  function highlight(members) {
    selectedIds = new Set(members.map(({ id }) => id));
    markSelected();
  }

  const zoom = d3.zoom().scaleExtent([1, MAX_ZOOM]).translateExtent([[0, 0], [WIDTH, HEIGHT]])
    // One finger scrolls the page until someone zooms in, otherwise phones get stuck on the map.
    .filter((event) => !event.button && !(event.type === 'touchstart' && event.touches.length < 2 && transform.k === 1))
    .on('start', (event) => event.sourceEvent && onClear())
    .on('zoom', (event) => {
      transform = event.transform;
      world.attr('transform', transform);
      svg.style('touch-action', transform.k === 1 ? 'pan-y' : 'none');
      drawHearts();
    });
  svg.call(zoom).on('dblclick.zoom', null).on('click', () => onClear());
  // d3-zoom sets touch-action to none, which would block page scrolling before the first zoom.
  svg.style('touch-action', 'pan-y');

  const animated = (duration) => (prefersReducedMotion() ? svg : svg.transition().duration(duration));

  function flyTo([x, y], scale, duration = 700) {
    const target = d3.zoomIdentity.translate(WIDTH / 2, HEIGHT / 2).scale(scale).translate(-x, -y);
    animated(duration).call(zoom.transform, target);
  }

  const resizeObserver = new ResizeObserver(drawHearts);
  resizeObserver.observe(container);
  drawHearts();

  return {
    svg,
    overlay,
    project,
    drawHearts,
    highlight,
    flyTo,
    heartFor: (id) => hearts.filter(({ members }) => members.some((member) => member.id === id)).node(),
    zoomBy: (factor) => animated(300).call(zoom.scaleBy, factor),
    reset: () => animated(500).call(zoom.transform, d3.zoomIdentity),
    destroy: () => { svg.interrupt(); resizeObserver.disconnect(); },
  };
}

/** The dotted route with a heart in the Atlantic that is printed on every card. */
function drawCardFlight(world, projection) {
  const at = (lon, lat) => projection([lon, lat]).map((n) => n.toFixed(1)).join(',');
  const route = [
    `M${at(-80, -6)}`,
    `C${at(-72, 2)} ${at(-64, 13)} ${at(-73, 13)}`,
    `C${at(-84, 12)} ${at(-70, -6)} ${at(-50, 0)}`,
    `C${at(-40, 3)} ${at(-34, 9)} ${at(-31, 16)}`,
    `C${at(-46, 17)} ${at(-58, 27)} ${at(-50, 34)}`,
    `C${at(-46, 38)} ${at(-40, 36)} ${at(-39, 31)}`,
    `C${at(-37, 39)} ${at(-26, 41)} ${at(-24, 33)}`,
    `C${at(-22, 27)} ${at(-27, 20)} ${at(-31, 16)}`,
    `C${at(-24, 25)} ${at(-10, 38)} ${at(-1, 33)}`,
    `C${at(5, 28)} ${at(-4, 22)} ${at(-9, 28)}`,
    `C${at(-15, 38)} ${at(-14, 54)} ${at(26, 60)}`,
  ].join(' ');
  world.append('path').attr('class', 'route').attr('d', route);
  const [x, y] = projection([31, 60.5]);
  world.append('path').attr('class', 'plane').attr('d', PLANE).attr('transform', `translate(${x},${y}) rotate(-6) scale(1.1)`);
}

export function addPlane(overlay) {
  const holder = overlay.append('g').attr('class', 'constant-size');
  const plane = holder.append('path').attr('class', 'plane').attr('d', PLANE);
  return {
    moveTo([x, y], angle) {
      holder.node().dataset.at = `translate(${x},${y})`;
      plane.attr('transform', `translate(0,${-PLANE_CLEARANCE}) rotate(${angle}) scale(1.7)`);
    },
  };
}
