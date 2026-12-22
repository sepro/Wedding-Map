# Wedding-Map

An interactive world map of the honeymoon suggestions our wedding guests wrote on cards.

- `docs/`: the website, plain HTML, CSS and JavaScript without a build step
- `docs/data/suggestions.json`: all suggestions, this is the only file to edit when a detail changes
- `docs/js/layouts/`: one file per layout option
- `data/card-photos/`: photos of the cards, with surnames covered

## Run locally

```sh
python3 -m http.server --directory docs
```

Then open http://localhost:8000.

## Data format

One record per suggested destination; a card with two destinations has two records with the same `photo` and `card`.
Lines a guest left empty are `null` (or `[]` for names). `coordinates` is `null` when a place could not be located.
Coordinates mark the approximate middle of a country, island or region.

## Publish

GitHub: Settings > Pages > Deploy from a branch > `main`, folder `/docs`.

## Credits

Coastlines from [Natural Earth](https://www.naturalearthdata.com) via world-atlas, drawn with [D3](https://d3js.org) and
topojson-client (ISC). Fonts: Satisfy (Apache 2.0) and Caveat (OFL).
