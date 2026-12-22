import { loadSuggestions, loadLand } from './data.js';
import { mountGuestbook } from './guestbook.js';

const site = document.getElementById('site');

try {
  const [suggestions, land] = await Promise.all([loadSuggestions(), loadLand()]);
  site.replaceChildren();
  mountGuestbook(site, { suggestions, land });
} catch (error) {
  console.error(error);
  site.textContent = 'The map could not be loaded. Please refresh the page.';
}
