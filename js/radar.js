// Precipitation-type radar for the Weather Channel page (US and territories). The work is done by wxcast/js/ptype.js, shared with the retro channel; this adds the page's colors and picture format.
window.GTPRadar = (function () {
  const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const RAMP = {   // light → heavy
    1: ["#58e048", "#28c020", "#109010", "#086008", "#f8f000", "#f8a800", "#f04800", "#b80000"],   // rain
    2: ["#3868c8", "#5890e8", "#80b8f8", "#a8d8f8", "#d0f0f8", "#f8f8f8"],   // snow
    3: ["#f8b8d8", "#f888c0", "#f058a8", "#d83090", "#b81078", "#900060", "#700048"] };   // ice
  const RGB = Object.fromEntries(Object.entries(RAMP).map(([k, v]) => [k, v.map(hex)]));
  // which of NOAA's regional mosaics covers a point (null = none)
  const regionOf = (lat, lon) => lat > 50 && lon < -129 ? "alaska" : lat < 24 && lon < -150 && lon > -165 ? "hawaii" : lat < 21 && lat > 10 && lon > -70 && lon < -60 ? "carib"
    : lat < 20 && lat > 8 && lon > 140 && lon < 150 ? "guam" : lat > 20 && lat < 55 && lon > -130 && lon < -60 ? "conus" : null;
  // box: { x0, y0, x1, y1 } in web map meters (EPSG:3857) and the picture size { w, h }. → { url, ice }; ice = false when the ice data couldn't be loaded
  async function frame(reg, time, box) {
    const r = await PTYPE.frame(reg, time, box, RGB), blob = await new Promise(ok => r.img.toBlob(ok));
    if (!blob) throw new Error("picture");
    return { url: URL.createObjectURL(blob), ice: r.ice };
  }
  return { regionOf, times: (reg, count) => PTYPE.times(reg, count), frame, legend: { Rain: RAMP[1], Snow: RAMP[2], Ice: RAMP[3] } };
})();
