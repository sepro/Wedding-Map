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

export const HEART_SHAPE = 'M0,8 C-13,-1 -9,-11 -4,-10 C-1.5,-9.6 0,-7 0,-5.5 C0,-7 1.5,-9.6 4,-10 C9,-11 13,-1 0,8Z';

function icon(className, viewBox, shape) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', shape);
  svg.append(path);
  return svg;
}

const MAGNIFIER = 'M17,10.5 A6.5,6.5 0 1 1 4,10.5 A6.5,6.5 0 1 1 17,10.5 M15.2,15.2 L21,21 M7.5,10.5 H13.5';

export const heartIcon = () => icon('heart-icon', '-11 -12 22 22', HEART_SHAPE);
export const zoomInIcon = () => icon('line-icon', '0 0 24 24', `${MAGNIFIER} M10.5,7.5 V13.5`);
export const zoomOutIcon = () => icon('line-icon', '0 0 24 24', MAGNIFIER);

function visitedMark() {
  const mark = element('span', 'note-visited', icon('line-icon', '0 0 24 24', 'M4,13 L9.5,18.5 L20,6'));
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', 'We have been here');
  mark.title = 'We have been here';
  return mark;
}

const namesOn = ({ suggestedBy }) => (suggestedBy.length ? suggestedBy : ['a guest']);

function joinNames(names) {
  // "a guest" reads best at the end: "Herman & a guest".
  const signed = names.filter((name) => name !== 'a guest');
  return [...signed, ...names.slice(signed.length).map(() => 'a guest')].join(' & ');
}

function tipContent(mustSee, names) {
  const guests = element('span', 'note-guest', `Suggested by ${joinNames(names)}`);
  return element('div', 'tip', ...(mustSee ? [element('span', 'note-must', mustSee)] : []), guests);
}

/** One place with everything the guests said about it. */
export function placeContent({ destination, tips, cardCount, visited }) {
  const heading = element('strong', 'note-place', destination);
  if (visited) heading.append(visitedMark());
  const parts = [heading];
  if (cardCount > 1) {
    const count = element('span', 'note-count', heartIcon(), String(cardCount));
    count.title = `Recommended on ${cardCount} cards`;
    parts[0] = element('div', 'note-heading', heading, count);
  }
  const withDetails = tips.filter(({ mustSee }) => mustSee);
  const nameOnly = tips.filter(({ mustSee }) => !mustSee);
  parts.push(...withDetails.map((tip) => tipContent(tip.mustSee, namesOn(tip))));
  // Guests who only wrote down the destination share a single line.
  if (nameOnly.length) parts.push(tipContent(null, nameOnly.flatMap(namesOn)));
  return parts;
}
