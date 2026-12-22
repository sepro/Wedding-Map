import { destinationOf, guestsOf, isOnMap } from './data.js';

export function element(tag, className = '', ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function button(className, label, onClick, accessibleName = label) {
  const node = element('button', className, label);
  node.type = 'button';
  node.setAttribute('aria-label', accessibleName);
  node.addEventListener('click', onClick);
  return node;
}

/** One guest's suggestion. Lines that were left empty on the paper card are skipped. */
export function noteContent(suggestion) {
  const parts = [element('strong', 'note-place', destinationOf(suggestion))];
  if (suggestion.mustSee) parts.push(element('span', 'note-must', suggestion.mustSee));
  const guests = guestsOf(suggestion);
  if (guests) parts.push(element('span', 'note-guest', `Suggested by ${guests}`));
  return parts;
}

export function unlocatedNote(suggestions) {
  const lines = suggestions.filter((suggestion) => !isOnMap(suggestion)).map((suggestion) => {
    const details = [guestsOf(suggestion), suggestion.mustSee].filter(Boolean).join(': ');
    return `${destinationOf(suggestion)} (${details})`;
  });
  return element('p', 'unlocated', lines.length ? `Still looking for ${lines.join(', ')}` : '');
}
