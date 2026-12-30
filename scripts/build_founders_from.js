#!/usr/bin/env node
/*
 * Where founders worked before: data/founders_from.js, from the founder line of every record in data.js.
 *
 *     node scripts/build_founders_from.js            writes the file
 *     node scripts/build_founders_from.js --show     also prints every line it used
 *
 * A name on its own is not a job. A founder counts only when the record says "ex-", "former",
 * "veteran of", "years at" or the like right beside the employer. The line itself is kept, so a reader
 * can judge it. The checked lists in data.js (FOUNDER_MAFIAS) come first, and the SpaceX one is used alone.
 * Read by directory.js ("Founder was at") and exitwatch.html.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'data', 'founders_from.js');

// key, name shown, how the employer is written, and the companies here that are that employer
const PLACES = [
  ['spacex', 'SpaceX', 'space ?x', ['SpaceX']],
  ['tesla', 'Tesla', 'tesla', []],
  ['google', 'Google and DeepMind', 'google|deep ?mind|google x|alphabet', ['Isomorphic Labs']],
  ['waymo', 'Waymo', 'waymo', ['Waymo']],
  ['apple', 'Apple', 'apple', []],
  ['palantir', 'Palantir', 'palantir', ['Palantir']],
  ['anduril', 'Anduril', 'anduril', ['Anduril Industries']],
  ['blue-origin', 'Blue Origin', 'blue origin', ['Blue Origin']],
  ['nasa', 'NASA and JPL', 'nasa|jpl|jet propulsion lab(?:oratory)?', []],
  ['primes', 'Boeing, Lockheed, Northrop or RTX', 'boeing|lockheed(?: martin)?|skunk works|northrop(?: grumman)?|raytheon|rtx|pratt (?:&|and) whitney|l3harris|general dynamics', []],
  ['military', 'The armed forces', 'us (?:army|navy|air force|marine)|u\\.s\\. (?:army|navy|air force|marine)|navy seals?|marine corps|air force|army ranger|green beret|special (?:operations|forces)|west point|naval (?:officer|aviator)|navy (?:officer|pilot|veteran)|army (?:officer|veteran)|fighter pilot', []],
  ['darpa', 'DARPA', 'darpa', []],
  ['labs', 'A US national laboratory', 'los alamos|livermore|llnl|sandia|oak ridge|ornl|argonne|idaho national lab|pnnl|brookhaven|national renewable energy lab|nrel|lawrence berkeley', []],
  ['openai', 'OpenAI', 'openai', []],
  ['meta', 'Meta', 'meta|facebook|oculus', []],
  ['microsoft', 'Microsoft', 'microsoft', []],
  ['amazon', 'Amazon', 'amazon', []],
  ['nvidia', 'Nvidia', 'nvidia', []],
  ['intel', 'Intel', 'intel', []],
  ['qualcomm', 'Qualcomm', 'qualcomm', []],
  ['uber', 'Uber', 'uber', []]
];
const FEWEST = 3;
const CHECKED = { palantir: 'Palantir Mafia', google: 'Google/DeepMind Alumni', military: 'US Military & Intel Alumni', tesla: 'Tesla/Autopilot Alumni', nasa: 'NASA/JPL Alumni', anduril: 'Anduril / Palmer Luckey Network', spacex: 'SpaceX Mafia' };

// Parts of a founder line that say where someone used to work: "ex-Tesla, Apple", "former NASA engineer",
// "12 years at Boeing", "SpaceX veteran", "led propulsion at Blue Origin".
function past(line) {
  const parts = [];
  const add = rx => { for (const m of line.matchAll(rx)) parts.push(m[1]); };
  add(/\b(?:ex[- –]|former(?:ly)?\b|previously\b|left\b|veterans? (?:of|from)\b|alum\w* of\b|spent\b|worked\b|(?:\d+|six|seven|eight|nine|ten|twelve|fifteen|twenty)\+? years?\b|led\b|ran\b|headed\b|built\b|was\b|early\b|came from\b|from\b)([^;()]{0,90})/gi);
  add(/([^;(),]{0,60})\b(?:veterans?|alum(?:ni|nus|na)?|vet|engineers?|employee|director|vp|officer|pilot|scientist|staff|manager|lead|chief|fellow)\b/gi);
  return parts.join(' ; ');
}
// What an employer's name also turns up in without anyone having worked there.
const NOT_WORK = /\b(?:investor|backed|funded|customer|contract(?:s|or)? (?:with|from|for)|acquired by|sold (?:it )?to|spin(?:off|out|-off|-out)|partner|supplier|award|grant|intern(?:ship|ed)?|scholar|prize|competitor|advis[eo]r|board|to join|incubated|not a founder|darpa subt)\b/i;

// "A Person (what they did), B Person (what they did)" -> one entry a person, brackets and all.
function people(line) {
  const out = [''];
  let depth = 0;
  for (const letter of line) {
    if (letter === '(') depth += 1;
    if (letter === ')') depth -= 1;
    if (!depth && (letter === ',' || letter === ';')) out.push(''); else out[out.length - 1] += letter;
  }
  return out.map(text => text.trim().replace(/^(?:and|with|CEO) /, '')).filter(Boolean);
}

function read(line, rx) {
  return people(line).filter(person => {
    if (!new RegExp('(?:^|[^\\w])(?:' + rx + ')(?=$|[^\\w])', 'i').test(past(person))) return false;
    const at = person.search(new RegExp('(?:' + rx + ')', 'i'));
    return !NOT_WORK.test(person.slice(Math.max(0, at - 25), at + 40));
  });
}

function build(COMPANIES, FOUNDER_MAFIAS) {
  const here = new Set(COMPANIES.map(c => c.name));
  return PLACES.map(([key, name, rx, itself]) => {
    const checked = (((FOUNDER_MAFIAS || {})[CHECKED[key]] || {}).companies || []).filter(c => here.has(c.company) && !itself.includes(c.company) && !/not a founder|challenge winner/i.test(c.founders));
    const found = new Map(checked.map(c => [c.company, c.founders || '']));
    if (key !== 'spacex') COMPANIES.forEach(c => {
      if (found.has(c.name) || itself.includes(c.name)) return;
      const who = read(c.founder || '', rx);
      if (who.length) found.set(c.name, who.join('; '));
    });
    return { key, name, companies: [...found] };
  }).filter(place => place.companies.length >= FEWEST).sort((a, b) => b.companies.length - a.companies.length || a.name.localeCompare(b.name));
}

if (require.main === module) {
  const page = vm.createContext({ console, window: {} });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8') + '\n;window.C = COMPANIES; window.M = FOUNDER_MAFIAS;', page);
  const list = build(page.window.C, page.window.M);
  fs.writeFileSync(OUT, '// Where founders worked before, from the founder line of each record. Made by scripts/build_founders_from.js.\n' +
    'const FOUNDERS_FROM = ' + JSON.stringify(list).replace(/\{"key"/g, '\n{"key"') + ';\n');
  list.forEach(place => {
    console.log(String(place.companies.length).padStart(4) + '  ' + place.name);
    if (process.argv.includes('--show') && place.key !== 'spacex') place.companies.forEach(c => console.log('        ' + c[0] + ': ' + c[1].slice(0, 200)));
  });
}
module.exports = { build, read, people, PLACES };
