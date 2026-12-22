import { element, unlocatedNote } from '../dom.js';
import { createMap } from '../map.js';
import { createTooltip, zoomControls } from '../controls.js';

const EUROPE_AND_AFRICA = [520, 215];

/** The map fills the window, notes pop up next to the hearts. */
export function mountAtlas(site, { suggestions, land }) {
  const stage = element('section', 'stage');
  site.append(stage);
  const tooltip = createTooltip(stage);
  const map = createMap(stage, { suggestions, land, onSelect: tooltip.show, onClear: tooltip.hide });
  stage.append(
    element('header', 'atlas-title', element('h1', '', 'Our honeymoon map'),
      element('p', '', 'Every heart is a tip from a wedding guest.')),
    zoomControls(() => map),
    unlocatedNote(suggestions),
  );

  // A whole world squeezed into a portrait phone would be a thin strip, so start closer.
  const { clientWidth, clientHeight } = stage;
  const fillingScale = Math.min(3, clientHeight / (clientWidth / 2) * 0.8);
  if (fillingScale > 1.3) map.flyTo(EUROPE_AND_AFRICA, fillingScale, 0);
  return map.destroy;
}
