import { HEART_SHAPE } from './dom.js';
import { createFlight } from './flight.js';
import { beat, popIn, prefersReducedMotion } from './motion.js';

const WIDTH = 1000;
const HEIGHT = 500;
const MAX_ZOOM = 14;
// Hearts closer together than this (in screen pixels) are hard to hit separately.
const MERGE_DISTANCE = 24;
const COMFORTABLE_TARGET_RADIUS = 20;
// Longer than one beat, so a heart is not restarted while the plane is still above it.
const BEAT_PAUSE_MS = 2500;
const IDLE_BEAT_MS = 3500;

/**
 * Draws the world with a heart per destination.
 * A number on a heart is how many cards recommended that place. Places too close together to tell apart share
 * a double heart with a plus until someone zooms in. Visited places are green, and so is the rear heart of a
 * double one when only some of its places were visited.
 * onSelect receives the places under a heart plus the heart's node, onClear fires when the pointer leaves.
 */
export function createMap(container, { places, land, onSelect, onClear }) {
  const projection = d3.geoNaturalEarth1().fitExtent([[12, 12], [WIDTH - 12, HEIGHT - 12]], land);
  const project = ({ lat, lon }) => projection([lon, lat]);
  const pins = places.map((place) => ({ place, point: project(place.coordinates) }));

  const svg = d3.select(container).append('svg')
    .attr('class', 'world').attr('viewBox', `0 0 ${WIDTH} ${HEIGHT}`)
    .attr('role', 'group').attr('aria-label', 'World map with honeymoon suggestions');

  const foilId = 'gold-foil';
  svg.append('defs').append('pattern')
    .attr('id', foilId).attr('patternUnits', 'userSpaceOnUse').attr('width', WIDTH).attr('height', HEIGHT)
    .append('image').attr('href', 'images/gold-land.jpg').attr('width', WIDTH).attr('height', HEIGHT);

  const world = svg.append('g');
  const outline = d3.geoPath(projection)(land);
  // A darker copy, slightly shifted, gives the foil a raised edge.
  world.append('path').attr('class', 'land-edge').attr('d', outline).attr('transform', 'translate(.7,1)');
  world.append('path').attr('class', 'land').attr('fill', `url(#${foilId})`).attr('d', outline);
  createFlight(world, projection, { onFly: beatHeartsBelow });
  const heartLayer = world.append('g');

  let transform = d3.zoomIdentity;
  let selectedPlaces = new Set();
  let hearts = heartLayer.selectAll('g');

  const pixelsPerUnit = () => (svg.node().getScreenCTM()?.a || 1) * transform.k;

  function mergeNearby() {
    const clusters = [];
    const distance = MERGE_DISTANCE / pixelsPerUnit();
    for (const { place, point } of pins) {
      const near = clusters.find((cluster) => Math.hypot(cluster.x - point[0], cluster.y - point[1]) < distance);
      if (near) {
        near.members.push(place);
        near.points.push(point);
        near.x = d3.mean(near.points, (p) => p[0]);
        near.y = d3.mean(near.points, (p) => p[1]);
      } else {
        clusters.push({ x: point[0], y: point[1], members: [place], points: [point] });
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

  const holdsSeveral = ({ members }) => members.length > 1;
  const symbolOn = ({ members: [place, ...others] }) => {
    if (others.length) return '+';
    return place.cardCount > 1 ? String(place.cardCount) : '';
  };
  const heartScale = (cluster) => (symbolOn(cluster) ? 1.45 : 1.1);
  const describe = ({ members }) =>
    members.map(({ destination, cardCount, visited }) => `${destination} (${cardCount}${visited ? ', visited' : ''})`).join('; ');

  const canSplit = ({ points }) =>
    points.some((p) => Math.hypot(p[0] - points[0][0], p[1] - points[0][1]) > 0.5) && transform.k < MAX_ZOOM;

  function drawHearts() {
    const unit = 1 / pixelsPerUnit();
    hearts = heartLayer.selectAll('g.heart')
      .data(mergeNearby(), (cluster) => cluster.members.map(({ destination }) => destination).join('|'))
      .join((enter) => {
        const heart = enter.append('g').attr('class', 'heart')
          .classed('visited', ({ members }) => members.every(({ visited }) => visited))
          .classed('partly-visited', ({ members }) => members.some(({ visited }) => visited)).attr('tabindex', 0).attr('role', 'button')
          .attr('aria-label', describe);
        heart.append('circle').attr('class', 'heart-target');
        heart.filter(holdsSeveral).append('path').attr('class', 'heart-behind').attr('d', HEART_SHAPE).attr('transform', 'translate(5,-3.5)');
        heart.append('path').attr('class', 'heart-front').attr('d', HEART_SHAPE);
        heart.filter(symbolOn).append('text').attr('y', 1.5).text(symbolOn);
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

  const isSelected = ({ members }) => members.some((place) => selectedPlaces.has(place));
  const markSelected = () => hearts.classed('selected', isSelected);

  function select(cluster, node) {
    highlight(cluster.members);
    onSelect(cluster.members, node, canSplit(cluster));
  }

  function activate(event, cluster) {
    event.stopPropagation();
    const alreadyOpen = cluster.members.every((place) => selectedPlaces.has(place));
    // A first tap on a phone only reveals the suggestions, a second one zooms in.
    if (alreadyOpen && canSplit(cluster)) {
      onClear();
      flyTo([cluster.x, cluster.y], Math.min(MAX_ZOOM, transform.k * 3));
    } else {
      select(cluster, event.currentTarget);
    }
  }

  function highlight(members) {
    selectedPlaces = new Set(members);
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
    heartFor: (place) => hearts.filter(({ members }) => members.includes(place)).node(),
    zoomBy: (factor) => animated(300).call(zoom.scaleBy, factor),
    reset: () => animated(500).call(zoom.transform, d3.zoomIdentity),
  };
}
