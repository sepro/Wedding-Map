# Wedding-Map

An interactive world map of the honeymoon suggestions our wedding guests wrote on cards.

- `docs/`: the website, plain HTML, CSS and JavaScript without a build step
- `docs/data/suggestions.json`: all suggestions, this is the only file to edit when a detail changes
- `docs/js/guestbook.js`: the page itself, a map linked to the list of suggestions
- `docs/js/flight.js`: the dotted route and the plane, with its timing at the top of the file
- `data/card-photos/`: photos of the cards, with surnames covered

The number on a heart is how many cards recommended that place. Suggestions with the same `place` and `country` are
combined, so spell those the same way.

`docs/images/` holds the gold foil texture of the map, the favicon and the image shown when someone shares the link. That image and the descriptions in
`docs/index.html` mention 30 places, update them when that number changes.

Set `visited` to `true` to give a place a green checkmark and a green heart.

## Run locally

```sh
python3 -m http.server --directory docs
```

Then open http://localhost:8000.

## Data format

One record per suggested destination; a card with two destinations has two records with the same `photo` and `card`.
Lines a guest left empty are `null` (or `[]` for names).
`coordinates` mark the approximate middle of a country, island or region.

## Publish

GitHub: Settings > Pages > Deploy from a branch > `main`, folder `/docs`.

## Credits

Coastlines from [Natural Earth](https://www.naturalearthdata.com) via world-atlas, drawn with [D3](https://d3js.org) and
topojson-client (ISC). Fonts: Satisfy (Apache 2.0) and Caveat (OFL).
