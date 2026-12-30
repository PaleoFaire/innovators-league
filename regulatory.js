// ─── RULES, PERMITS AND APPROVALS ───
// Four lists of official decisions, each row linked to its notice or record (helpers in records.js):
//   data/reactor_permits.json          kept by hand from the regulator's notices
//   data/federal_register_auto.js      each day, scripts/fetch_federal_register.py
//   data/clinical_trials_active.json   each week, scripts/fetch_clinical_trials.py
//   data/fda_actions_raw.json          each week, scripts/fetch_fda_approvals.py
// Until 29 Dec 2026 the page also carried typed tables with made-up progress figures, and trials of companies
// that are not in the database.

document.addEventListener('DOMContentLoaded', function() {
  safeInit('reactors', initReactors);
  safeInit('fedRegister', initFedRegister);
  safeInit('trials', initTrials);
  safeInit('fda', initFDA);
  safeInit('sectionObserver', initSectionObserver);
});

function showCount(id, n) {
  var el = document.getElementById(id);
  if (el) el.textContent = n.toLocaleString('en-US');
}

function initReactors() {
  recordTable('reactors', 'data/reactor_permits.json', ['company', 'project', 'status'], function(r) {
    return '<tr>' +
      '<td>' + companyLink(r.company) + '</td>' +
      '<td class="gov-small">' + escapeHtml(r.project) + '</td>' +
      '<td class="gov-money">' + escapeHtml(r.stage) + '</td>' +
      '<td class="gov-small">' + escapeHtml(r.status) + '</td>' +
      '<td class="gov-small gov-short">' + sourceLink(r.url, formatDateAbsolute(r.date)) + '</td>' +
    '</tr>';
  }, 30, 'projects', function(rows) { showCount('reg-permits', rows.length); });
}

var TRIAL_STATUS = {
  RECRUITING: 'Recruiting', NOT_YET_RECRUITING: 'Not yet recruiting', ACTIVE_NOT_RECRUITING: 'Running, places filled',
  ENROLLING_BY_INVITATION: 'By invitation', COMPLETED: 'Finished', TERMINATED: 'Stopped early', WITHDRAWN: 'Withdrawn before it began', SUSPENDED: 'Paused'
};

function phaseWords(phase) {
  var numbers = String(phase || '').match(/\d/g);
  if (/EARLY/.test(phase)) return 'Early phase 1';
  return numbers ? 'Phase ' + numbers.join(' and ') : 'Device or other';
}

function initTrials() {
  recordTable('trials', 'data/clinical_trials_active.json', ['company', 'title', 'illnesses', 'nctId'], function(t) {
    return '<tr>' +
      '<td>' + companyLink(t.company) + '</td>' +
      '<td class="gov-small">' + sourceLink(t.url, truncate(t.title, 150)) + '<span class="gov-from">' + escapeHtml(truncate(t.illnesses, 90)) + '</span></td>' +
      '<td class="gov-short">' + phaseWords(t.phase) + '</td>' +
      '<td class="gov-small">' + escapeHtml(TRIAL_STATUS[t.status] || 'Not stated') + (t.whyStopped ? '<span class="gov-from">' + escapeHtml(truncate(t.whyStopped, 160)) + '</span>' : '') + '</td>' +
      '<td>' + (t.enrollment ? Number(t.enrollment).toLocaleString('en-US') : '') + '</td>' +
      '<td class="gov-small gov-short">' + (t.completionDate ? escapeHtml(formatDateAbsolute(t.completionDate)) : '') + '</td>' +
    '</tr>';
  }, 25, 'trials', function(rows) {
    rows.forEach(function(t) { t.illnesses = (t.conditions || []).join(', '); });
    showCount('reg-trials', rows.length);
  });
}

function initFDA() {
  recordTable('fda', 'data/fda_actions_raw.json', ['company', 'product', 'action'], function(f) {
    return '<tr>' +
      '<td>' + companyLink(f.company) + '</td>' +
      '<td class="gov-small">' + escapeHtml(f.product) + '</td>' +
      '<td>' + escapeHtml(f.action) + '</td>' +
      '<td class="gov-small gov-short">' + escapeHtml(formatDateAbsolute(f.date)) + '</td>' +
      '<td class="gov-small">' + sourceLink(f.url, f.number) + '</td>' +
    '</tr>';
  }, 25, 'decisions', function(rows) { showCount('reg-decisions', rows.length); });
}
