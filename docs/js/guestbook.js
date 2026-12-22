import { destinationOf } from './data.js';
import { element, noteContent } from './dom.js';
import { createMap } from './map.js';
import { slideIn } from './motion.js';
import { createTooltip, zoomControls } from './controls.js';

const ROWS_IN_VIEW = 10;

/** Map and a readable list of all cards side by side, linked in both directions. */
export function mountGuestbook(site, { suggestions, land }) {
  const stage = element('section', 'stage');
  const list = element('ul', 'guest-list');
  const search = element('input', 'guest-search');
  search.id = 'guest-search';
  search.type = 'search';
  search.placeholder = 'Find a guest or place';
  search.setAttribute('aria-label', 'Find a guest or place');
  site.append(
    stage,
    element('aside', 'guest-panel', element('h1', '', 'Our honeymoon guest book'), search, list),
  );

  const tooltip = createTooltip(stage);
  const map = createMap(stage, {
    suggestions, land,
    onSelect(members, heart, canZoom) {
      tooltip.show(members, heart, canZoom);
      markRows(members, true);
      scrollListTo(members);
    },
    onClear: clear,
  });
  stage.append(zoomControls(() => map));

  function clear() {
    tooltip.hide();
    map.highlight([]);
    markRows([]);
  }
  function markRows(members, fromMap = false) {
    const ids = new Set(members.map(({ id }) => id));
    rows.forEach((row, id) => {
      row.classList.toggle('selected', ids.has(id));
      row.classList.toggle('from-map', fromMap && ids.has(id));
    });
  }
  function scrollListTo(members) {
    const top = Math.min(...members.map(({ id }) => rows.get(id).offsetTop));
    // scrollIntoView would also move the whole page on phones, where the list sits below the map.
    list.scrollTo({ top: top - list.offsetTop - 12, behavior: 'smooth' });
  }
  function showOnMap(suggestion) {
    markRows([suggestion]);
    map.highlight([suggestion]);
    tooltip.show([suggestion], map.heartFor(suggestion.id), false);
  }

  const rows = new Map(
    [...suggestions]
      .sort((a, b) => destinationOf(a).localeCompare(destinationOf(b)))
      .map((suggestion) => {
        const row = element('li', 'note', ...noteContent(suggestion));
        row.tabIndex = 0;
        row.addEventListener('pointerenter', (event) => event.pointerType === 'mouse' && showOnMap(suggestion));
        row.addEventListener('pointerleave', (event) => event.pointerType === 'mouse' && clear());
        row.addEventListener('focus', () => showOnMap(suggestion));
        row.addEventListener('click', () => showOnMap(suggestion));
        return [suggestion.id, row];
      }),
  );
  list.append(...rows.values());
  [...rows.values()].slice(0, ROWS_IN_VIEW).forEach((row, index) => slideIn(row, 200 + index * 70));

  search.addEventListener('input', () => {
    const wanted = search.value.trim().toLowerCase();
    rows.forEach((row) => { row.hidden = !row.textContent.toLowerCase().includes(wanted); });
  });
}
