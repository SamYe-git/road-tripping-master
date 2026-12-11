// The phone's location for the Today page (AGENTS.md rule 15): watched only while the page is open and visible,
// stopped when it is hidden or left. The position stays in memory; today.js sends it, rounded to 4 decimals, only
// to OSRM. Nothing here stores or sends it.

var OPTIONS = { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 };

var handlers = null;          // { position({ lat, lon }), off(reason) } while watching
var watchId = null;

function clear() {
  if (watchId == null) return;
  try {
    navigator.geolocation.clearWatch(watchId);
  } catch (e) {
    // nothing to stop
  }
  watchId = null;
}

function found(p) {
  if (handlers) handlers.position({ lat: p.coords.latitude, lon: p.coords.longitude });
}

// 1: refused, 3: timed out, otherwise unavailable. A timeout keeps the watch going: a later fix still arrives.
function failed(e) {
  if (!handlers) return;
  handlers.off(e && e.code === 1 ? 'denied' : e && e.code === 3 ? 'timeout' : 'unavailable');
}

function start() {
  if (!handlers || watchId != null) return;
  if (!navigator.geolocation) {
    handlers.off('unsupported');
    return;
  }
  try {
    watchId = navigator.geolocation.watchPosition(found, failed, OPTIONS);
  } catch (e) {
    handlers.off('unavailable');
  }
}

// Back to the front: ask again; hidden: stop
function onVisibility() {
  if (document.hidden) clear();
  else start();
}

// Watches the location: h.position({ lat, lon }) on every fix, h.off(reason) when it can't be had
// ('denied', 'timeout', 'unavailable' or 'unsupported')
export function watchLocation(h) {
  stopLocation();
  handlers = h;
  document.addEventListener('visibilitychange', onVisibility);
  if (!document.hidden) start();
}

export function stopLocation() {
  handlers = null;
  document.removeEventListener('visibilitychange', onVisibility);
  clear();
}
