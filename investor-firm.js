/*
 * One investor (investor-firm.html?firm=khosla+ventures): who they are, the rounds they led in the past year, who they
 * invest beside, and all their companies in the shared directory (directory.js). Any investor in the database has a page.
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), html = text => escapeHtml(String(text == null ? '' : text));
  const link = new URLSearchParams(location.search), asked = (link.get('firm') || link.get('f') || '').trim();
  const known = VC_FIRMS.find(f => [f.name, f.shortName].some(name => name.toLowerCase() === asked.toLowerCase()));
  const key = investorKeyOf(known ? known.name : asked), fund = INVESTOR_INDEX.get(key);

  if (!fund) {
    $('firm-name').textContent = 'Investor not found';
    $('firm-line').innerHTML = (asked ? 'Nobody called ' + html(asked) + ' has backed a company in the database. ' : '') + '<a href="investors.html">See every investor</a>';
    return;
  }

  const firm = known || VC_FIRMS.find(f => investorKeyOf(f.name) === key), sameFirm = name => investorKeyOf(name) === key;
  document.title = fund.name + ' · ROS Innovators League';
  $('firm-name').textContent = fund.name;
  $('firm-line').innerHTML = firm ? [html(firm.hq), 'Founded ' + html(firm.founded), /^[~$]/.test(firm.aum) ? 'Manages ' + html(firm.aum.replace(/\s*\(.*/, '')) : '',
    firm.flagshipFund ? 'Newest fund: ' + html(firm.flagshipFund) : ''].filter(Boolean).join('. ') + '. ' + sourceLink(firm.website, firm.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))
    : 'Backs ' + fund.count + (fund.count === 1 ? ' company' : ' companies') + ' in the database.';
  if (firm) {
    $('firm-about').hidden = false;
    $('firm-about').innerHTML = '<div><h2>What it says it looks for</h2><p>' + html(firm.thesis) + '</p></div><div><h2>Partners to know</h2><p>' + firm.keyPartners.map(html).join(', ') + '</p></div>';
  }

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], month = date => /^\d{4}-\d{2}/.test(date) ? months[+date.slice(5, 7) - 1] + ' ' + date.slice(0, 4) : '';
  const company = (name, right, under) => '<li><a href="company.html?slug=' + encodeURIComponent(companyToSlug(name)) + '">' + html(name) + '</a><span>' + html(right) + '</span>' + (under ? '<p>' + html(under) + '</p>' : '') + '</li>';
  const beside = fund.coInvestors.filter(c => c.overlap > 1 && !INVESTORS_NOT_LISTED.has(c.key)).slice(0, 6).map(c =>
    '<li><a href="investor-firm.html?firm=' + encodeURIComponent(c.key).replace(/%20/g, '+') + '">' + html(c.name) + '</a><span>' + c.overlap + '</span></li>');

  fetch('data/fund_moves.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(moves => {
    moves = moves || { led: [], first: [] };
    const rounds = moves.led.filter(f => sameFirm(f.firm)).flatMap(f => f.rounds);
    Directory.start({
      title: fund.name + ' companies', view: 'list', names: fund.companySet, keep: 'firm=' + encodeURIComponent(key).replace(/%20/g, '+'),
      panels: [
        ['Rounds it led, past 12 months', rounds.slice(0, 6).map(r => company(r.company, r.amount && r.amount !== 'Undisclosed' ? r.amount : 'No sum given', [r.round, month(r.date)].filter(Boolean).join(', ')))],
        ['Newest on its own page', moves.first.filter(f => sameFirm(f.firm)).slice(0, 6).map(f => company(f.company, month(f.date)))],
        ['Invests beside', beside]
      ]
    });
  });
})();
