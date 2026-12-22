import { loadSuggestions, loadLand } from './data.js';
import { mountCard } from './layouts/card.js';
import { mountAtlas } from './layouts/atlas.js';
import { mountGuestbook } from './layouts/guestbook.js';
import { mountJourney } from './layouts/journey.js';

const LAYOUTS = [
  { id: 'card', label: 'The card', mount: mountCard },
  { id: 'atlas', label: 'Full map', mount: mountAtlas },
  { id: 'guestbook', label: 'Guest book', mount: mountGuestbook },
  { id: 'journey', label: 'The journey', mount: mountJourney },
];

const site = document.getElementById('site');
const picker = document.getElementById('layout-picker');

function selectedLayout() {
  return LAYOUTS.find((layout) => `#${layout.id}` === location.hash) ?? LAYOUTS[0];
}

function renderPicker(selected) {
  picker.replaceChildren(
    ...LAYOUTS.map((layout, index) => {
      const link = document.createElement('a');
      link.href = `#${layout.id}`;
      link.textContent = `${index + 1}. ${layout.label}`;
      if (layout === selected) link.setAttribute('aria-current', 'page');
      return link;
    }),
  );
}

let unmountCurrent = () => {};

function render(content) {
  const layout = selectedLayout();
  unmountCurrent();
  renderPicker(layout);
  document.body.dataset.layout = layout.id;
  site.replaceChildren();
  unmountCurrent = layout.mount(site, content);
}

try {
  const [suggestions, land] = await Promise.all([loadSuggestions(), loadLand()]);
  render({ suggestions, land });
  addEventListener('hashchange', () => render({ suggestions, land }));
} catch (error) {
  console.error(error);
  site.textContent = 'The map could not be loaded. Please refresh the page.';
}
