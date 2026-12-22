const ANTARCTICA_LATITUDE = -60;

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path}: ${response.status}`);
  return response.json();
}

export const loadSuggestions = () => fetchJson('data/suggestions.json');

export async function loadLand() {
  const topology = await fetchJson('data/land-50m.json');
  const polygons = topojson
    .feature(topology, topology.objects.land)
    .features.flatMap(({ geometry }) =>
      geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates,
    );
  // The printed cards leave Antarctica out, which also gives the other continents more room.
  const inhabited = polygons.filter(
    ([outline]) => Math.max(...outline.map(([, lat]) => lat)) > ANTARCTICA_LATITUDE,
  );
  return { type: 'MultiPolygon', coordinates: inhabited };
}

const destinationOf = ({ place, country }) => [place, country].filter(Boolean).join(', ');

/** Combines all suggestions for the same destination into one place, sorted by name. */
export function groupByPlace(suggestions) {
  return d3.groups(suggestions, destinationOf)
    .map(([destination, tips]) => ({
      destination,
      tips,
      coordinates: tips[0].coordinates,
      // One card is one recommendation, also when a couple signed it together.
      cardCount: tips.length,
      visited: tips.some(({ visited }) => visited),
    }))
    .sort((a, b) => a.destination.localeCompare(b.destination));
}
