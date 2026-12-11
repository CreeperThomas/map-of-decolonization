# Theme API (round-1 prototypes)

All seven styles run on one engine (`shared/core.js`) and one demo dataset (`shared/demo-data.js`).
A style is a folder `themes/<id>/` with `theme.js` (default-exported object) and `theme.css`.
Because the engine is shared, a camera from one theme and a card from another can be combined
by copying the `camera` block of one and the `card` / `renderCard` / card CSS of another.

## Page structure (built by the engine)

```
.mod-app [data-theme] [data-view=world|region] [data-act=1|2] [data-region] [data-year] [data-flight=in|out]
  classes: is-ready is-flying is-landed has-card is-narrow is-playing is-finale is-rewinding is-scrubbing
  CSS vars: --k (zoom scale), --inv-k (1/k)
  .mod-stage
    svg.mod-map
      defs                         ← #pat-settler, #pat-nodata (theme may redefine in defs())
      g.mod-viewport               ← zoom transform applies here (map space)
        g.layer-under              ← theme decorations under the land (decorate())
        path.mod-sphere, path.mod-graticule
        g.layer-land > path.country[data-id][data-region][data-status][data-power] (.in-region .is-hover)
        g.layer-settler > path.settler   (fill url(#pat-settler))
        path.mod-borders (internal borders), path.mod-coast
        g.layer-region > path.region-shape[data-region] (.is-active .is-hover)
        g.layer-maplabels, g.layer-custom  ← theme map-space layers
      g.mod-overlay                ← screen space, constant size; repositioned every zoom tick
        g.layer-labels > g.label.label-region | g.label.label-country (.in-region .is-big-enough) > text
        g.layer-markers > g.marker[data-id][data-region][data-kind] (.is-local .is-active)
        g.layer-overlay-custom
    svg.mod-connector > path.mod-connector-path, circle.mod-connector-end   (.is-open .is-offscreen [data-side])
    .mod-card-layer > .mod-card-pos (placed by engine via transform; .is-sheet [data-side])
                        > article.mod-card (.is-open .is-closing .is-sheet [data-side])  ← animate this freely
                          vars: --anchor-x/--anchor-y (connector end, card-local px), --marker-x/--marker-y
  .mod-header (.mod-title .mod-subtitle .mod-demo-badge)
  .mod-year (.mod-year-kicker .mod-year-value .mod-year-act)
  .mod-acts > button.mod-act-btn[data-act] (.is-active)
  .mod-legend (lg-head, lg-list, lg-row, lg-swatch, lg-ramp …)
  .mod-timeline > button.mod-play, .mod-track (.mod-track-rail .mod-track-fill .mod-ticks > .mod-tick .mod-thumb)
  .mod-scene-note  .mod-region-banner (.mod-region-name .mod-region-hint)  .mod-world-hint
  button.mod-back  .mod-finale > .mod-finale-text
```

## Theme object

| key | meaning |
|---|---|
| `id`, `name`, `tagline` | identity |
| `projection()` | returns a d3 projection (default `d3.geoEqualEarth()`), fitted to the world insets |
| `palette` | `{ admin:{A..E}, home?:{A..E}, other, independent, trade(t∈[0,1]), tradeBin?(key '0'–'5'), zero, nodata?, before?, na }` — `tradeBin` colours the author's Act II classes, `before` the years before a country is counted |
| `fill(country, status, act, ctx)` | optional override of a country fill; return falsy to fall back |
| `worldInsets`, `regionInsets`, `cardInsets` | `{top,right,bottom,left}` or `(w,h,isNarrow) => {...}` |
| `camera` | `duration` (ms or `'auto'`), `speed`, `minDuration`, `maxDuration`, `ease`, `rho`, `interpolate`, `maxScale`, `clickBias`, `backDuration`, `cardPanDuration` |
| `card` | `connector: 'line'|'elbow'|'curve'|'none'`, `gap`, `sides` order, `sheetBreakpoint`, `sheetMaxRatio` |
| `labels` | `{ countries, regions, minArea }` |
| `text` | UI strings: `title worldHint regionHint emptyRegionHint back sceneNote finale` |
| `timing` | `{ hold, keyHold, keyYears, keyYearsAct2, transition, readyCap, finaleHold, rewind, resumeAfterAct }` (ms; see DEFAULTS in core.js) |
| `defs(defsSel, ctx)` | add/replace SVG patterns, gradients, filters |
| `decorate(ctx)` | draw map-space extras into `ctx.layers.under/custom/maplabels` (called on every resize) |
| `mount(ctx)` | once, after DOM build — add extra DOM, move slots |
| `renderMarker(sel, ctx)` | fill each `g.marker` (keep a generous transparent hit shape) |
| `renderCard(event, region, ctx)` | return HTML string or element; include an element with `[data-close]` |
| `renderLegend(act, ctx)` | return HTML for `.mod-legend` (default legend is fine to restyle) |
| `onZoom(transform, ctx)`, `onFlyStart(info, ctx)`, `onFlyEnd(info, ctx)`, `onState(evt, ctx)`, `onCardPosition(info, ctx)` | hooks |
| `onColors(act, year, ctx)` | after every recolour (`applyColors`), e.g. to set per-year hatching in Act II |

`ctx` = `{ app, d3, topojson, topo, root, svg, defs, layers, projection, path, state, countries, regions, events, powers, settler, acts, keyframes, width, height, transform, flyToRegion, openCard, closeCard, backToWorld, on, esc }`.

## Interaction contract (all themes)

1. World view → first click on land or an event point flies the camera (pan + zoom, centred toward the click) into that region; local markers appear.
2. Second click on a local marker opens the card beside it, joined to it, with the map still visible.
3. Closing the card keeps the local view. "Back to world" flies home. Year and act never change on any of these.
4. Phone width (< 640 px): the card becomes a bottom sheet with a connector to the marker; the engine pans the marker above the sheet.

Check with `node tests/flow.mjs --out <dir> <themeId>` (desktop 1440×900 and phone 390×844).
