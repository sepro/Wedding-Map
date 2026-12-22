import { groupByPlace } from './data.js';
import { element, heartIcon, placeContent } from './dom.js';
import { createMap } from './map.js';
import { scrollBehavior, slideIn } from './motion.js';
import { createTooltip, zoomControls } from './controls.js';

const ROWS_IN_VIEW = 10;

const PHONE = matchMedia('(max-width: 760px)');

function createNavigation() {
  const linkTo = (id, label) => {
    const link = element('a', '', label);
    link.href = `#${id}`;
    return link;
  };
  const navigation = element('nav', 'site-nav', linkTo('map', 'Map'), linkTo('guest-book', 'Guest book'));
  navigation.setAttribute('aria-label', 'Page sections');
  return navigation;
}

function createSearch(onSearch) {
  const search = element('input', 'guest-search');
  search.id = 'guest-search';
  search.type = 'search';
  search.placeholder = 'Find a guest or place';
  search.setAttribute('aria-label', 'Find a guest or place');
  search.addEventListener('input', () => onSearch(search.value.trim().toLowerCase()));
  return search;
}

/** Map and a readable list of all places, linked in both directions. */
export function mountGuestbook(site, { suggestions, land }) {
  const places = groupByPlace(suggestions);
  const stage = element('section', 'stage');
  const list = element('ul', 'guest-list');
  const noResults = element('p', 'no-results', 'Nobody by that name, and no such place either.');
  noResults.hidden = true;
  const panel = element('section', 'guest-panel', createSearch(filterRows), noResults, list);
  stage.id = 'map';
  panel.id = 'guest-book';
  site.append(
    createNavigation(),
    element('header', 'site-header',
      heartIcon(),
      element('h1', '', 'Our honeymoon guest book'),
      element('p', '', `${places.length} places our guests picked for us`)),
    stage,
    panel,
  );

  const tooltip = createTooltip(stage);
  const map = createMap(stage, {
    places, land,
    onSelect(members, heart, canZoom) {
      tooltip.show(members, heart, canZoom);
      markRows(members, true);
      revealRows(members);
    },
    onClear: clear,
  });
  stage.append(
    element('div', 'map-tools', element('p', 'map-hint', 'Tap a heart'), zoomControls(() => map)),
  );

  function clear() {
    tooltip.hide();
    map.highlight([]);
    markRows([]);
  }
  function markRows(members, fromMap = false) {
    rows.forEach((row, place) => {
      row.classList.toggle('selected', members.includes(place));
      row.classList.toggle('from-map', fromMap && members.includes(place));
    });
  }
  function revealRows(members) {
    const first = d3.least(members, (place) => rows.get(place).offsetTop);
    const row = rows.get(first);
    if (PHONE.matches) {
      // The whole page scrolls here, so move only as far as needed and keep the map in sight.
      row.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
    } else {
      list.scrollTo({ top: row.offsetTop - list.offsetTop - 12, behavior: scrollBehavior() });
    }
  }
  function showOnMap(place) {
    markRows([place]);
    map.highlight([place]);
    tooltip.show([place], map.heartFor(place), false);
  }
  function filterRows(wanted) {
    rows.forEach((row) => { row.hidden = !row.textContent.toLowerCase().includes(wanted); });
    noResults.hidden = [...rows.values()].some((row) => !row.hidden);
  }

  const rows = new Map(places.map((place) => {
    const row = element('li', 'note', ...placeContent(place));
    row.tabIndex = 0;
    row.addEventListener('pointerenter', (event) => event.pointerType === 'mouse' && showOnMap(place));
    row.addEventListener('pointerleave', (event) => event.pointerType === 'mouse' && clear());
    row.addEventListener('focus', () => showOnMap(place));
    row.addEventListener('click', () => {
      showOnMap(place);
      if (!PHONE.matches) return;
      // The map may be far up the page by now. The chosen card moves along, to just below it.
      markRows([place], true);
      stage.scrollIntoView({ behavior: scrollBehavior() });
    });
    return [place, row];
  }));
  list.append(...rows.values());
  [...rows.values()].slice(0, ROWS_IN_VIEW).forEach((row, index) => slideIn(row, 200 + index * 70));
}
