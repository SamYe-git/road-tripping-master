// Town search (Open-Meteo Geocoding, as in MP3; replaced by Photon in build step 3)

import { el } from './ui.js';

var GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search?count=5&name=';

function townLabel(r) {
  return [r.name, r.admin1, r.country].filter(Boolean).join(', ');
}

var US_STATES = {
  'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA', 'Colorado': 'CO',
  'Connecticut': 'CT', 'Delaware': 'DE', 'District of Columbia': 'DC', 'Washington, D.C.': 'DC', 'Florida': 'FL', 'Georgia': 'GA',
  'Hawaii': 'HI', 'Idaho': 'ID', 'Illinois': 'IL', 'Indiana': 'IN', 'Iowa': 'IA', 'Kansas': 'KS', 'Kentucky': 'KY',
  'Louisiana': 'LA', 'Maine': 'ME', 'Maryland': 'MD', 'Massachusetts': 'MA', 'Michigan': 'MI', 'Minnesota': 'MN',
  'Mississippi': 'MS', 'Missouri': 'MO', 'Montana': 'MT', 'Nebraska': 'NE', 'Nevada': 'NV', 'New Hampshire': 'NH',
  'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', 'Ohio': 'OH',
  'Oklahoma': 'OK', 'Oregon': 'OR', 'Pennsylvania': 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC',
  'South Dakota': 'SD', 'Tennessee': 'TN', 'Texas': 'TX', 'Utah': 'UT', 'Vermont': 'VT', 'Virginia': 'VA',
  'Washington': 'WA', 'West Virginia': 'WV', 'Wisconsin': 'WI', 'Wyoming': 'WY'
};

// "VT" for a US state, otherwise the full region, or the country when there is no region
function regionOf(r) {
  if (r.country_code === 'US' && US_STATES[r.admin1]) return US_STATES[r.admin1];
  return r.admin1 || r.country || '';
}

// Returns an array of matches ([] when the response has no results field). Throws on a failed request.
async function searchTowns(q) {
  var response = await fetch(GEO_URL + encodeURIComponent(q));
  if (!response.ok) throw new Error('Geocoding HTTP ' + response.status);
  var data = await response.json();
  return data.results || [];
}

// Wires an input, its match list and its error line to the town search.
// Used by Start, Destination and the add-stop card.
export function townSearch(input, list, err) {
  var field = { picked: null };
  var timer = null;
  var latest = 0; // only the newest search may draw its results

  function showErr(msg) {
    err.textContent = msg;
    err.hidden = false;
  }

  function clearErr() {
    err.hidden = true;
    err.textContent = '';
    input.removeAttribute('aria-invalid');
  }

  function drawPills(matches) {
    list.replaceChildren();
    matches.forEach(function (r) {
      var b = el('button', 'pick', townLabel(r));
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () {
        field.picked = { name: r.name, region: regionOf(r), label: townLabel(r), lat: r.latitude, lon: r.longitude };
        input.value = r.name;
        list.replaceChildren(); // the pick is made: close the match list
        input.focus();          // the pill is gone, so keep focus on the field
        clearErr();
      });
      list.appendChild(b);
    });
  }

  async function run(q) {
    var mine = ++latest;
    try {
      var matches = await searchTowns(q);
      if (mine !== latest) return;
      if (!matches.length) {
        list.replaceChildren(el('p', 'hint', 'No town called “' + q + '”. Check the spelling.'));
        return;
      }
      drawPills(matches);
    } catch (e) {
      if (mine !== latest) return;
      list.replaceChildren();
      showErr('Couldn’t search towns. Check your connection, then try again.');
    }
  }

  input.addEventListener('input', function () {
    field.picked = null; // typing again un-picks the town
    clearErr();
    clearTimeout(timer);
    latest++; // drop any search still in flight
    var q = input.value.trim();
    if (q.length < 2) { list.replaceChildren(); return; }
    timer = setTimeout(function () { run(q); }, 300);
  });

  field.invalid = function (msg) {
    input.setAttribute('aria-invalid', 'true');
    showErr(msg);
  };
  // Sets the picked town from outside (restoring a saved trip), or clears the field with null
  field.set = function (p) {
    field.picked = p;
    input.value = p ? p.name : '';
    list.replaceChildren();
    clearErr();
  };
  return field;
}

export function townField(id) {
  return townSearch(document.getElementById(id), document.getElementById(id + 'Results'), document.getElementById(id + 'Err'));
}
