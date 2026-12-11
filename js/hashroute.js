// Pure parsing of the page's address (no DOM): the trip id in #/plan/:id and #/trip/:id/today, and the view link's
// id in #/share/:shareId

var UUID = '([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})';
var PLAN_RE = new RegExp('^#/plan/' + UUID + '$');
var SHARE_RE = new RegExp('^#/share/' + UUID + '$');
var TODAY_RE = new RegExp('^#/trip/' + UUID + '/today$');

// The trip id in "#/plan/<uuid>" (lower case), or null
export function tripIdOf(hash) {
  var m = PLAN_RE.exec(String(hash || ''));
  return m ? m[1].toLowerCase() : null;
}

// The view link's id in "#/share/<uuid>" (lower case), or null
export function shareIdOf(hash) {
  var m = SHARE_RE.exec(String(hash || ''));
  return m ? m[1].toLowerCase() : null;
}

// The trip id in "#/trip/<uuid>/today" (lower case), or null
export function todayIdOf(hash) {
  var m = TODAY_RE.exec(String(hash || ''));
  return m ? m[1].toLowerCase() : null;
}
