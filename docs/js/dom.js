import { destinationOf, guestsOf } from './data.js';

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
