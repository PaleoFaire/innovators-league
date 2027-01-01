#!/usr/bin/env node
/**
 * Which companies a news story is tagged to: mentionsCompany() in
 * scripts/company_master_list.js. Until 1 Jan 2027 a name of two words or more
 * matched anywhere in the text, so "a tech company" was tagged H Company and
 * "nuclear turbines in Poland" Nuclear Turbines.
 *
 *     node scripts/tests/test_news_names.js    # exit 1 on failure
 *
 * No network.
 */
const assert = require('assert');
const { mentionsCompany } = require('../company_master_list.js');

const CASES = [
  ['Navy bets on maritime robotics as shipyards strain', []],
  ['GE Vernova wins order for nuclear turbines in Poland', []],
  ['A tech company unveils a new chip', []],
  ['QuEra says universal quantum computing is near', ['QuEra Computing']],
  ['Trade rift widens between Washington and the Dutch', []],
  ['Tar sands producer raises $400M', []],
  ['Maritime robotics startup Ulysses raises $38M', ['Ulysses Robotics']],
  ['Maritime Robotics raises €28 million', ['Maritime Robotics']],
  ['Nuclear Turbines raises £15M', ['Nuclear Turbines']],
  ['H Company opens a New York office', ['H Company']],
  ['inVia Robotics signs a grocer', ['inVia Robotics']],
  ['iPronics Raises $125M', ['iPronics']],
  ['TAR raises $120m to build off-grid power for AI', ['TAR']],
];
for (const [text, want] of CASES) {
  assert.deepStrictEqual(mentionsCompany(text).map(c => c.name).sort(), want, text);
}
console.log(`ok ${CASES.length} headlines are tagged to the companies they name`);
