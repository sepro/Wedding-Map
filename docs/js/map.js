import { destinationOf } from './data.js';
import { createFlight } from './flight.js';
import { beat, popIn, prefersReducedMotion } from './motion.js';

const WIDTH = 1000;
const HEIGHT = 500;
const MAX_ZOOM = 14;
// Hearts closer together than this (in screen pixels) are hard to hit separately.
const MERGE_DISTANCE = 24;
const COMFORTABLE_TARGET_RADIUS = 20;
const HEART = 'M0,8 C-13,-1 -9,-11 -4,-10 C-1.5,-9.6 0,-7 0,-5.5 C0,-7 1.5,-9.6 4,-10 C9,-11 13,-1 0,8Z';
// Longer than one beat, so a heart is not restarted while the plane is still above it.
const BEAT_PAUSE_MS = 2500;
const IDLE_BEAT_MS = 3500;

/**
 * Draws the world with a heart per destination.
 * onSelect receives the suggestions under a heart plus the heart's node, onClear fires when the pointer leaves.
 */
export function createMap(container, { suggestions, land, onSelect, onClear }) {
  const projection = d3.geoNaturalEarth1().fitExtent([[12, 12], [WIDTH - 12, HEIGHT - 12]], land);
  const project = ({ lat, lon }) => projection([lon, lat]);
  const places = suggestions.map((suggestion) => ({ suggestion, point: project(suggestion.coordinates) }));

  const svg = d3.select(container).append('svg')
    .attr('class', 'world').attr('viewBox', `0 0 ${WIDTH} ${HEIGHT}`)
    .attr('role', 'group').attr('aria-label', 'World map with honeymoon suggestions');

  const goldId = 'land-gold';
  const gradient = svg.append('defs').append('linearGradient')
    .attr('id', goldId).attr('gradientUnits', 'userSpaceOnUse').attr('x1', 150).attr('x2', 850);
  gradient.append('stop').attr('class', 'land-west').attr('offset', '15%');
  gradient.append('stop').attr('class', 'land-east').attr('offset', '75%');

  const world = svg.append('g');
  world.append('path').attr('class', 'land').attr('fill', `url(#${goldId})`).attr('d', d3.geoPath(projection)(land));
  createFlight(world, projection, { onFly: beatHeartsBelow });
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
    .on('zoom', (event) => {
      // Clearing on 'start' would deselect a heart on mouse down, before its click arrives.
      if (event.sourceEvent) onClear();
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

  const lastBeats = new WeakMap();

  function beatOnce(node) {
    const now = performance.now();
    if (now - (lastBeats.get(node) ?? -Infinity) < BEAT_PAUSE_MS) return;
    lastBeats.set(node, now);
    beat(node);
  }
  function beatHeartsBelow([x, y]) {
    hearts.filter((cluster) => Math.hypot(cluster.x - x, cluster.y - y) < COMFORTABLE_TARGET_RADIUS / pixelsPerUnit())
      .each(function beatBelow() { beatOnce(this); });
  }

  new ResizeObserver(drawHearts).observe(container);
  drawHearts();
  hearts.each(function appear({ x }) { popIn(this, 300 + x * 1.4); });
  d3.interval(() => beatOnce(d3.shuffle(hearts.nodes())[0]), IDLE_BEAT_MS);

  return {
    highlight,
    heartFor: (id) => hearts.filter(({ members }) => members.some((member) => member.id === id)).node(),
    zoomBy: (factor) => animated(300).call(zoom.scaleBy, factor),
    reset: () => animated(500).call(zoom.transform, d3.zoomIdentity),
  };
}
