import { destinationOf, guestsOf, isOnMap } from '../data.js';
import { button, element, unlocatedNote } from '../dom.js';
import { createMap } from '../map.js';
import { zoomControls } from '../controls.js';

/** One oversized suggestion card: choosing a heart fills in its handwritten lines. */
export function mountCard(site, { suggestions, land }) {
  const field = (label) => {
    const ink = element('span', 'ink');
    return { ink, row: element('p', 'card-line', element('span', 'card-label', label), ink) };
  };
  const guest = field('Suggested by:');
  const destination = field('Destination:');
  const mustSee = field('Must see/eat:');
  const mapHolder = element('div', 'map-holder');
  const position = element('span', 'card-position');
  const pager = element(
    'div', 'card-pager',
    button('', '‹', () => turn(-1), 'Previous note here'), position,
    button('', '›', () => turn(1), 'Next note here'),
  );

  const card = element(
    'section', 'big-card', guest.row, mapHolder, destination.row, mustSee.row,
    element('div', 'card-footer', zoomControls(() => map), pager),
  );
  site.append(
    element('header', 'card-header', element('h1', '', 'Where should we go?'),
      element('p', '', 'Pick a heart to read what our wedding guests suggested.')),
    card, unlocatedNote(suggestions),
  );

  let notes = [];
  let current = 0;

  function write() {
    const note = notes[current];
    guest.ink.textContent = guestsOf(note);
    destination.ink.textContent = destinationOf(note);
    mustSee.ink.textContent = note.mustSee ?? '';
    pager.classList.toggle('single', notes.length < 2);
    position.textContent = `${current + 1} of ${notes.length} here`;
  }
  function turn(step) {
    current = (current + step + notes.length) % notes.length;
    write();
  }
  function open(members) {
    notes = members;
    current = 0;
    write();
  }

  const map = createMap(mapHolder, { suggestions, land, onSelect: open });
  // Starting with a finished card shows straight away how the lines work.
  const example = suggestions.find((note) => isOnMap(note) && note.suggestedBy.length && note.place && note.mustSee);
  open([example]);
  map.highlight([example]);
  return map.destroy;
}
