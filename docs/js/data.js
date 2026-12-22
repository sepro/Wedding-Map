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

export const isOnMap = (suggestion) => suggestion.coordinates !== null;

export const destinationOf = ({ place, country }) => [place, country].filter(Boolean).join(', ');

export const guestsOf = ({ suggestedBy }) => suggestedBy.join(' & ');

export function groupByLocation(suggestions) {
  const groups = d3.group(
    suggestions.filter(isOnMap),
    ({ coordinates }) => `${coordinates.lat},${coordinates.lon}`,
  );
  return [...groups.values()];
}
