// Pure trip logic: arrival and leave times, the best gap for a new stop, validation, Google Maps links. No DOM, no fetch.

// ---------- Arrival and leave times ----------

// "9:40 AM", or "Sat 1:15 AM" when it's no longer the departure day
export function clock(d, startDay) {
  var t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === startDay.toDateString()) return t;
  return d.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + t;
}

export function stayErrText(arrival, depart) {
  return 'Leave after you arrive (' + clock(new Date(arrival), depart) + ').';
}

// Arrival and leave times for every stop, from Leave (a datetime-local value), the legs,
// each Quick stop's minutes and each Stay's Leave on. Per stop:
//   arrival  ms, or null once the time is unknown
//   day      the departure day its arrival is shown against
//   unset    true when the time is unknown because a Stay before it has no Leave on
//   earliest true when a Quick stop before it has no minutes yet
//   late     true on a Stay whose stored Leave on falls before its arrival
//   leave    ms, or null; leaveDay is the departure day it is shown against
export function stopTimes(stops, legs, leave) {
  var depart = leave ? new Date(leave) : null;  // the day that needs no weekday
  var t = depart ? depart.getTime() : null;
  var unset = false;          // true after a Stay with no Leave on
  var guess = false;          // true once a Quick stop before this one has no minutes yet
  return stops.map(function (s, i) {
    var x = { arrival: null, day: depart, unset: false, earliest: false, late: false, leave: null, leaveDay: null };
    if (i > 0) {
      if (t != null) {
        t += Math.round(legs[i - 1].duration / 60) * 60000; // whole minutes, matching the leg label
        x.arrival = t;
      }
      x.unset = t == null && unset;
      x.earliest = t != null && guess;
    }
    if (i > 0 && i < stops.length - 1) {
      if (s.type === 'stay') {
        if (s.leaveOn) {
          var on = new Date(s.leaveOn).getTime();
          if (!depart) depart = new Date(on); // no Leave set: count days from this Leave on
          // A stored Leave on can fall behind the arrival when something earlier changes
          x.late = x.arrival != null && on < x.arrival;
          t = on;
          unset = false;
          guess = false;      // the times restart from a fixed Leave on
        } else {
          t = null;
          unset = true;
        }
      } else {
        if (s.minutes == null) guess = true;
        if (t != null) t += (s.minutes || 0) * 60000;
      }
    }
    x.leave = t;
    x.leaveDay = depart;
    return x;
  });
}

// The default Leave: the next full hour from now, as a datetime-local value ("2026-12-07T15:00")
export function nextFullHour(now) {
  var d = new Date(now.getTime());
  d.setMinutes(60, 0, 0);
  function two(n) { return String(n).padStart(2, '0'); }
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':00';
}

// ---------- Best gap ----------

// The gap where a new place adds the least drive time. table is an OSRM duration matrix over the
// n stops followed by the new place (index n). Returns i for the gap between stops i and i + 1,
// or -1 when no gap has a road to the place.
export function bestGap(table, n) {
  var best = -1, least = Infinity;
  for (var i = 0; i < n - 1; i++) {
    var to = table[i][n], from = table[n][i + 1], leg = table[i][i + 1];
    if (to == null || from == null || leg == null) continue;
    if (to + from - leg < least) {
      least = to + from - leg;
      best = i;
    }
  }
  return best;
}

// ---------- Validation ----------

// A saved trip's stops: at least two, each with a name and a position
export function validStops(list) {
  return Array.isArray(list) && list.length >= 2 && list.every(function (s) {
    return s && typeof s.lat === 'number' && typeof s.lon === 'number' && typeof s.name === 'string';
  });
}

// ---------- Google Maps links ----------

var MAPS_URL = 'https://www.google.com/maps/dir/?api=1&travelmode=driving';

function ll(s) { return s.lat + ',' + s.lon; }

export function legUrl(a, b) {
  return MAPS_URL + '&origin=' + encodeURIComponent(ll(a)) + '&destination=' + encodeURIComponent(ll(b));
}

export function routeMapsUrl(stops) {
  var url = legUrl(stops[0], stops[stops.length - 1]);
  var mid = stops.slice(1, -1).map(ll);
  if (mid.length) url += '&waypoints=' + encodeURIComponent(mid.join('|'));
  return url;
}
