// The pixel-art map under the radar on the Weather Channel page: the same look as the retro channel's map (wxcast/js/radar.js), cut into Leaflet tiles so it can be dragged and zoomed.
// Terrain: NASA Blue Marble color + USGS hill shading + NASA/OSM water mask, crushed to a few dithered colors. Borders: US Census (us-atlas) or Natural Earth (world-atlas).
// GTPRetroMap(L) → { land(us), lines(us), rain(url), cities(us) }; the first three make Leaflet layers.
window.GTPRetroMap = function (L) {
  const N = 128;   // each 256px map tile is drawn with 128 fat pixels
  const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const LAND = [["#182810", "#243818", "#345020", "#486030", "#606c40"], ["#302818", "#4c3c20", "#6c5430", "#8c7040", "#a88c58"]].map(r => r.map(hex));   // green, dry
  const SEA = ["#081848", "#102860", "#183878", "#204890"].map(hex);
  const GIBS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/";
  const canvas = () => { const k = document.createElement("canvas"); k.width = k.height = N; return k; };

  // a service's picture for one tile, shrunk to N x N. Past the deepest zoom it has, a piece of the bigger tile is used.
  async function pixels(url, { x, y, z }, deepest, smooth) {
    const up = Math.max(0, z - deepest), f = 2 ** up, size = 256 / f;
    const r = await fetch(url(z - up, x >> up, y >> up), { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("tile " + r.status);
    const g = canvas().getContext("2d", { willReadFrequently: true });
    g.imageSmoothingEnabled = smooth;
    g.drawImage(await createImageBitmap(await r.blob()), (x % f) * size, (y % f) * size, size, size, 0, 0, N, N);
    return g.getImageData(0, 0, N, N).data;
  }

  // ---------- borders: every line as numbers from 0 to 1 across the whole web map ----------
  const atlases = {};
  function atlas(us) {
    const key = us ? "us" : "world";
    return atlases[key] = atlases[key] || (async () => {
      const r = await fetch("https://cdn.jsdelivr.net/npm/" + (us ? "us-atlas@3/counties-10m.json" : "world-atlas@2/countries-50m.json"));
      if (!r.ok) throw new Error("borders");
      const t = await r.json(), { scale, translate } = t.transform;
      const arcs = t.arcs.map(a => {
        let u = 0, v = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
        const p = a.map(([du, dv]) => {
          const lon = (u += du) * scale[0] + translate[0], lat = Math.max(-85, Math.min(85, (v += dv) * scale[1] + translate[1]));
          const x = lon / 360 + .5, y = .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI);
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          return [x, y];
        });
        return { p, x0, x1, y0, y1 };
      });
      const used = o => { const s = new Set(); (function walk(a) { if (Array.isArray(a)) a.forEach(walk); else s.add(a < 0 ? ~a : a); })(o.geometries.map(g => g.arcs || [])); return [...s].map(i => arcs[i]); };
      return us ? { main: used(t.objects.states), small: used(t.objects.counties) } : { main: used(t.objects.countries), small: [] };
    })().catch(e => { delete atlases[key]; throw e; });
  }
  function draw(g, list, { x, y, z }, color, off) {   // crisp one-pixel lines
    const n = 2 ** z; g.fillStyle = color;
    for (const a of list) {
      if (a.x1 * n < x || a.x0 * n > x + 1 || a.y1 * n < y || a.y0 * n > y + 1) continue;
      let pu, pv;
      for (const [ax, ay] of a.p) {
        const u = (ax * n - x) * N, v = (ay * n - y) * N;
        if (pu !== undefined && Math.max(u, pu) >= -1 && Math.min(u, pu) < N && Math.max(v, pv) >= -1 && Math.min(v, pv) < N) {
          const steps = Math.max(1, Math.ceil(Math.max(Math.abs(u - pu), Math.abs(v - pv))));
          for (let q = 0; q <= steps; q++) g.fillRect(Math.floor(pu + (u - pu) * q / steps) + off, Math.floor(pv + (v - pv) * q / steps) + off, 1, 1);
        }
        pu = u; pv = v;
      }
    }
  }

  async function terrain(k, at) {
    const [col, mask, hill] = await Promise.all([
      pixels((z, x, y) => `${GIBS}BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`, at, 8, true),
      pixels((z, x, y) => `${GIBS}OSM_Land_Water_Map/default/GoogleMapsCompatible_Level9/${z}/${y}/${x}.png`, at, 9, true),
      pixels((z, x, y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSShadedReliefOnly/MapServer/tile/${z}/${y}/${x}`, at, 13, true).catch(() => null)]);   // US only
    const g = k.getContext("2d"), im = g.createImageData(N, N), water = p => mask[p * 4] > 100;
    for (let p = 0; p < N * N; p++) {
      const i = p * 4, x = p % N, y = p / N | 0, th = (BAYER[(y % 4) * 4 + x % 4] + .5) / 16;
      let c;
      if (water(p)) {
        const coast = [1, 2].some(d => (x >= d && !water(p - d)) || (x < N - d && !water(p + d)) || (y >= d && !water(p - d * N)) || (y < N - d && !water(p + d * N)));
        c = SEA[Math.min(3, Math.floor((coast ? 3 : Math.min(2.6, .4 + col[i + 2] / 55)) + th * .999))];
      } else {
        const r = col[i], gr = col[i + 1], b = col[i + 2], light = (r * 3 + gr * 4 + b) / 8, dry = Math.max(0, Math.min(1, (r - gr + 14) / 30));
        const v = Math.max(0, Math.min(3.99, (dry > .5 ? light / 52 : light / 34) + (hill ? (hill[i] - 243) / 22 : 0)));
        c = LAND[dry > th ? 1 : 0][Math.floor(v + th * .999)];
      }
      im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }

  const layer = (options, paint) => new (L.GridLayer.extend({
    createTile(at, done) { const k = canvas(); k.className = "wx-px"; paint(k, at).then(() => done(null, k), e => done(e, k)); return k; }
  }))(options);

  const land = us => layer({ attribution: 'Map: <a href="https://earthdata.nasa.gov/gibs">NASA</a>' + (us ? ", USGS, US Census" : ", Natural Earth") }, async (k, at) => {
    const g = k.getContext("2d");
    try { await terrain(k, at); } catch (e) { g.fillStyle = "#243818"; g.fillRect(0, 0, N, N); }   // map pictures down: plain land, the borders still show
    if (us && at.z >= 7) atlas(us).then(a => { g.globalAlpha = .4; draw(g, a.small, at, "#000", 0); }).catch(() => {});
  });
  const lines = us => layer({ pane: "wxlines" }, async (k, at) => {
    const a = await atlas(us), g = k.getContext("2d"); draw(g, a.main, at, "#000", 1); draw(g, a.main, at, "#d8d8c8", 0);
  });

  // ---------- RainViewer (radar outside the US), recolored to match the NOAA radar ----------
  // Its "Universal Blue" colors, light → heavy, with where each one sits on the scale (rainviewer.com/files/rainviewer_api_colors_table.csv)
  const RV = [["Rain", [["#cec087", 0], ["#88ddee", .15], ["#00a3e0", .3], ["#005588", .48], ["#ffee00", .5], ["#ffaa00", .62], ["#ff4400", .7], ["#c10000", .82], ["#ff77ff", 1]]],
    ["Snow", [["#bfffff", 0], ["#7fbfff", .3], ["#4f8fff", .6], ["#2f6fff", .8], ["#0f4fff", 1]]]];
  const table = [], seen = new Map();
  for (const [kind, stops] of RV) {
    const ramp = GTPRadar.legend[kind].map(hex);
    for (let s = 1; s < stops.length; s++) {
      const [a, pa] = stops[s - 1], [b, pb] = stops[s], A = hex(a), B = hex(b);
      for (let q = 0; q <= 1; q += .1) table.push([...A.map((v, i) => v + (B[i] - v) * q), ramp[Math.min(ramp.length - 1, Math.floor((pa + (pb - pa) * q) * ramp.length))]]);
    }
  }
  function recolor(r, g, b) {
    const key = r << 16 | g << 8 | b;
    if (!seen.has(key)) seen.set(key, table.reduce((best, c) => { const e = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; return e < best[0] ? [e, c[3]] : best; }, [1e9, null])[1]);
    return seen.get(key);
  }
  const rain = url => layer({ opacity: 0, zIndex: 5, attribution: 'Weather data by <a href="https://www.rainviewer.com/">RainViewer</a>' }, async (k, at) => {
    const d = await pixels((z, x, y) => `${url}/256/${z}/${x}/${y}/2/0_1.png`, at, 7, false), g = k.getContext("2d"), im = g.createImageData(N, N);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 100) continue;
      const c = recolor(d[i], d[i + 1], d[i + 2]); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });

  // ---------- city names, most important first ----------
  const WORLD = "London,51.5,-.1|Paris,48.9,2.4|Tokyo,35.7,139.7|Toronto,43.7,-79.4|Sydney,-33.9,151.2|Mexico City,19.4,-99.1|Berlin,52.5,13.4|Madrid,40.4,-3.7|Rome,41.9,12.5|Moscow,55.8,37.6|Delhi,28.6,77.2|Beijing,39.9,116.4|Cairo,30,31.2|Sao Paulo,-23.6,-46.6|Montreal,45.5,-73.6|Vancouver,49.3,-123.1|Seoul,37.6,127|Shanghai,31.2,121.5|Mumbai,19.1,72.9|Istanbul,41,29|Lagos,6.5,3.4|Johannesburg,-26.2,28|Buenos Aires,-34.6,-58.4|Bogota,4.7,-74.1|Lima,-12,-77|Santiago,-33.4,-70.7|Melbourne,-37.8,145|Auckland,-36.8,174.8|Singapore,1.4,103.8|Bangkok,13.8,100.5|Jakarta,-6.2,106.8|Manila,14.6,121|Hong Kong,22.3,114.2|Taipei,25,121.6|Osaka,34.7,135.5|Sapporo,43.1,141.4|Fukuoka,33.6,130.4|Calgary,51,-114.1|Edmonton,53.5,-113.5|Winnipeg,49.9,-97.1|Ottawa,45.4,-75.7|Quebec City,46.8,-71.2|Halifax,44.6,-63.6|Regina,50.4,-104.6|St John's,47.6,-52.7|New York,40.7,-74|Chicago,41.9,-87.6|Los Angeles,34.1,-118.2|Seattle,47.6,-122.3|Detroit,42.3,-83|Miami,25.8,-80.2|Dublin,53.3,-6.3|Edinburgh,56,-3.2|Glasgow,55.9,-4.3|Manchester,53.5,-2.2|Birmingham,52.5,-1.9|Cardiff,51.5,-3.2|Belfast,54.6,-5.9|Amsterdam,52.4,4.9|Brussels,50.9,4.4|Lyon,45.8,4.8|Marseille,43.3,5.4|Bordeaux,44.8,-.6|Munich,48.1,11.6|Hamburg,53.6,10|Frankfurt,50.1,8.7|Cologne,50.9,7|Zurich,47.4,8.5|Vienna,48.2,16.4|Prague,50.1,14.4|Warsaw,52.2,21|Krakow,50.1,19.9|Budapest,47.5,19|Milan,45.5,9.2|Naples,40.9,14.3|Barcelona,41.4,2.2|Valencia,39.5,-.4|Seville,37.4,-6|Lisbon,38.7,-9.1|Porto,41.2,-8.6|Copenhagen,55.7,12.6|Oslo,59.9,10.8|Bergen,60.4,5.3|Stockholm,59.3,18.1|Gothenburg,57.7,12|Helsinki,60.2,24.9|Riga,56.9,24.1|Tallinn,59.4,24.8|Vilnius,54.7,25.3|Bratislava,48.1,17.1|Athens,38,23.7|Bucharest,44.4,26.1|Sofia,42.7,23.3|Belgrade,44.8,20.5|Zagreb,45.8,16|Kyiv,50.5,30.5|Reykjavik,64.1,-21.9|St Petersburg,59.9,30.3|Ankara,39.9,32.9|Tel Aviv,32.1,34.8|Baghdad,33.3,44.4|Tehran,35.7,51.4|Riyadh,24.7,46.7|Dubai,25.2,55.3|Karachi,24.9,67|Lahore,31.5,74.3|Kolkata,22.6,88.4|Chennai,13.1,80.3|Bengaluru,13,77.6|Dhaka,23.8,90.4|Hanoi,21,105.8|Ho Chi Minh City,10.8,106.7|Kuala Lumpur,3.1,101.7|Guangzhou,23.1,113.3|Chengdu,30.7,104.1|Wuhan,30.6,114.3|Busan,35.2,129.1|Nairobi,-1.3,36.8|Addis Ababa,9,38.7|Accra,5.6,-.2|Casablanca,33.6,-7.6|Algiers,36.8,3.1|Tunis,36.8,10.2|Cape Town,-33.9,18.4|Durban,-29.9,31|Brisbane,-27.5,153|Perth,-32,115.9|Adelaide,-34.9,138.6|Canberra,-35.3,149.1|Hobart,-42.9,147.3|Darwin,-12.5,130.8|Wellington,-41.3,174.8|Christchurch,-43.5,172.6|Guadalajara,20.7,-103.3|Monterrey,25.7,-100.3|Cancun,21.2,-86.8|Tijuana,32.5,-117|Havana,23.1,-82.4|Kingston,18,-76.8|Panama City,9,-79.5|San Jose,9.9,-84.1|Caracas,10.5,-66.9|Quito,-.2,-78.5|Medellin,6.2,-75.6|Rio de Janeiro,-22.9,-43.2|Brasilia,-15.8,-47.9|Salvador,-13,-38.5|Porto Alegre,-30,-51.2|Montevideo,-34.9,-56.2";
  const parse = s => s.split("|").map(c => { const [name, lat, lon] = c.split(","); return { name, lat: +lat, lon: +lon }; });
  const cities = us => (us && typeof CITIES !== "undefined" ? (Array.isArray(CITIES) ? CITIES : parse(CITIES)) : parse(WORLD));   // CITIES: wxcast/js/cities.js

  return { land, lines, rain, cities };
};
