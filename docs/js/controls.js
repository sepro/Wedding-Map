import { button, element, noteContent } from './dom.js';

export function zoomControls(getMap) {
  return element(
    'div', 'zoom-controls',
    button('', '+', () => getMap().zoomBy(1.8), 'Zoom in'),
    button('', '−', () => getMap().zoomBy(1 / 1.8), 'Zoom out'),
    button('zoom-reset', 'Whole world', () => getMap().reset()),
  );
}

/** A small paper card that appears next to a heart. */
export function createTooltip(host) {
  const tooltip = element('div', 'tooltip');
  tooltip.setAttribute('role', 'status');
  tooltip.hidden = true;
  host.append(tooltip);

  return {
    show(suggestions, heart, canZoom) {
      tooltip.replaceChildren(
        ...suggestions.map((suggestion) => element('article', 'note', ...noteContent(suggestion))),
      );
      if (canZoom) tooltip.append(element('p', 'tooltip-hint', 'Click the heart to zoom in'));
      tooltip.classList.toggle('many', suggestions.length > 3);
      // Zooming in splits the group, so small screens can leave the details for the next step.
      tooltip.classList.toggle('crowded', canZoom && suggestions.length > 4);
      tooltip.hidden = false;
      placeBeside(tooltip, heart, host);
    },
    hide() {
      tooltip.hidden = true;
    },
  };
}

function placeBeside(tooltip, heart, host) {
  const margin = 10;
  const area = host.getBoundingClientRect();
  const pin = heart.querySelector('path').getBoundingClientRect();
  const pinX = pin.left + pin.width / 2 - area.left;
  const { offsetWidth: width, offsetHeight: height } = tooltip;
  const left = Math.max(margin, Math.min(pinX - width / 2, area.width - width - margin));
  const above = pin.top - area.top - height - margin;
  const below = pin.bottom - area.top + margin;
  const top = above >= margin ? above : Math.min(below, area.height - height - margin);
  // A tall note may not fit above or below, so it moves sideways rather than cover its own heart.
  const coversPin = top + height > pin.top - area.top && top < pin.bottom - area.top;
  const beside = pin.right - area.left + margin + width < area.width
    ? pin.right - area.left + margin
    : Math.max(margin, pin.left - area.left - margin - width);
  tooltip.style.left = `${coversPin ? beside : left}px`;
  tooltip.style.top = `${Math.max(margin, top)}px`;
}
