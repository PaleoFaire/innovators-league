#!/usr/bin/env node
/**
 * RSS News Aggregator for The Innovators League
 * Fetches news from multiple RSS feeds and filters for tracked companies.
 * Now using MASTER_COMPANY_LIST for 450+ company coverage.
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Import the master company list (450+ companies with aliases)
const { MASTER_COMPANY_LIST, mentionsCompany, nameAppearsIn, getAllSearchTerms, getStats } = require('./company_master_list.js');

// News sites read every day, each through the feed the site itself offers. What
// each one returned is saved to data/news_sources_status.json, so a site that
// moves or stops answering is noticed. A site that refuses is left out.
const RSS_FEEDS = [
  // Technology
  { name: 'TechCrunch', url: 'https://techcrunch.com/feed/', category: 'tech' },
  { name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/technology-lab', category: 'tech' },
  { name: 'Wired', url: 'https://www.wired.com/feed/rss', category: 'tech' },
  { name: 'MIT Tech Review', url: 'https://www.technologyreview.com/feed/', category: 'tech' },
  { name: 'IEEE Spectrum', url: 'https://spectrum.ieee.org/feeds/feed.rss', category: 'tech' },
  { name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', category: 'tech' },
  { name: 'GeekWire', url: 'https://www.geekwire.com/feed/', category: 'tech' },
  { name: 'Next Big Future', url: 'https://www.nextbigfuture.com/feed', category: 'tech' },
  { name: 'CNBC Technology', url: 'https://www.cnbc.com/id/19854910/device/rss/rss.html', category: 'tech' },
  // Defense
  { name: 'Defense News', url: 'https://www.defensenews.com/feed/', category: 'defense' },
  { name: 'Breaking Defense', url: 'https://breakingdefense.com/feed/', category: 'defense' },
  { name: 'Defense One', url: 'https://www.defenseone.com/rss/all/', category: 'defense' },
  { name: 'War on the Rocks', url: 'https://warontherocks.com/feed/', category: 'defense' },
  { name: 'DefenseScoop', url: 'https://defensescoop.com/feed/', category: 'defense' },
  { name: 'Defense Daily', url: 'https://www.defensedaily.com/feed/', category: 'defense' },
  { name: 'Inside Defense', url: 'https://insidedefense.com/rss.xml', category: 'defense' },
  { name: 'Air & Space Forces Magazine', url: 'https://www.airandspaceforces.com/feed/', category: 'defense' },
  { name: 'USNI News', url: 'https://news.usni.org/feed', category: 'defense' },
  { name: 'Naval News', url: 'https://www.navalnews.com/feed/', category: 'defense' },
  { name: 'The War Zone', url: 'https://www.twz.com/feed', category: 'defense' },
  { name: 'C4ISRNET', url: 'https://www.c4isrnet.com/feed/', category: 'defense' },
  { name: 'Tectonic', url: 'https://www.tectonicdefense.com/feed/', category: 'defense' },
  { name: 'DroneXL', url: 'https://dronexl.co/feed.xml', category: 'defense' },
  // Space and aircraft
  { name: 'SpaceNews', url: 'https://spacenews.com/feed/', category: 'space' },
  { name: 'Payload', url: 'https://payloadspace.com/feed/', category: 'space' },
  { name: 'NASASpaceflight', url: 'https://www.nasaspaceflight.com/feed/', category: 'space' },
  { name: 'Ars Technica Space', url: 'https://arstechnica.com/space/feed/', category: 'space' },
  { name: 'ESA News', url: 'https://www.esa.int/rss/latest-news-homepage.rss', category: 'space' },
  { name: 'NASA Breaking News', url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss', category: 'space' },
  { name: 'AVweb', url: 'https://avweb.com/feed/', category: 'aviation' },
  { name: 'FLYING', url: 'https://www.flyingmag.com/feed/', category: 'aviation' },
  { name: 'The Air Current', url: 'https://theaircurrent.com/feed/', category: 'aviation' },
  { name: 'eVTOL Insights', url: 'https://evtolinsights.com/feed/', category: 'aviation' },
  // Nuclear and energy
  { name: 'Nuclear Newswire', url: 'https://www.ans.org/news/feed/', category: 'nuclear' },
  { name: 'World Nuclear News', url: 'https://www.world-nuclear-news.org/rss', category: 'nuclear' },
  { name: 'NucNet', url: 'https://www.nucnet.org/feed.rss', category: 'nuclear' },
  { name: 'Fusion Industry Association', url: 'https://www.fusionindustryassociation.org/feed/', category: 'nuclear' },
  { name: 'POWER Magazine', url: 'https://www.powermag.com/feed/', category: 'energy' },
  { name: 'Utility Dive', url: 'https://www.utilitydive.com/feeds/news/', category: 'energy' },
  { name: 'Canary Media', url: 'https://www.canarymedia.com/rss.rss', category: 'energy' },
  { name: 'Heatmap', url: 'https://heatmap.news/feeds/feed.rss', category: 'energy' },
  { name: 'Latitude Media', url: 'https://www.latitudemedia.com/feed/', category: 'energy' },
  { name: 'Energy-Storage.news', url: 'https://www.energy-storage.news/feed/', category: 'energy' },
  { name: 'CleanTechnica', url: 'https://cleantechnica.com/feed/', category: 'energy' },
  { name: 'Electrek', url: 'https://electrek.co/feed/', category: 'autonomous' },
  // Chips, computing and quantum
  { name: 'EE Times', url: 'https://www.eetimes.com/feed/', category: 'chips' },
  { name: 'Semiconductor Engineering', url: 'https://semiengineering.com/feed/', category: 'chips' },
  { name: 'Data Center Knowledge', url: 'https://www.datacenterknowledge.com/rss.xml', category: 'chips' },
  { name: 'The Quantum Insider', url: 'https://thequantuminsider.com/feed/', category: 'quantum' },
  { name: 'Inside Quantum Technology', url: 'https://www.insidequantumtechnology.com/feed/', category: 'quantum' },
  // Robots, factories, materials and ships
  { name: 'The Robot Report', url: 'https://www.therobotreport.com/feed/', category: 'robotics' },
  { name: 'Robotics & Automation News', url: 'https://roboticsandautomationnews.com/feed/', category: 'robotics' },
  { name: '3D Printing Industry', url: 'https://3dprintingindustry.com/feed/', category: 'manufacturing' },
  { name: 'Manufacturing Dive', url: 'https://www.manufacturingdive.com/feeds/news/', category: 'manufacturing' },
  { name: 'Construction Dive', url: 'https://www.constructiondive.com/feeds/news/', category: 'manufacturing' },
  { name: 'Mining Technology', url: 'https://www.mining-technology.com/feed/', category: 'materials' },
  { name: 'C&EN', url: 'https://cen.acs.org/feeds/rss/latestnews.xml', category: 'materials' },
  { name: 'gCaptain', url: 'https://gcaptain.com/feed/', category: 'maritime' },
  { name: 'The Maritime Executive', url: 'https://maritime-executive.com/articles.rss', category: 'maritime' },
  // Biotech and medicine
  { name: 'STAT News', url: 'https://www.statnews.com/feed/', category: 'biotech' },
  { name: 'BioPharma Dive', url: 'https://www.biopharmadive.com/feeds/news/', category: 'biotech' },
  { name: 'MedTech Dive', url: 'https://www.medtechdive.com/feeds/news/', category: 'biotech' },
  { name: 'GEN', url: 'https://www.genengnews.com/feed/', category: 'biotech' },
  // Money, and news from Europe and Asia
  { name: 'Crunchbase News', url: 'https://news.crunchbase.com/feed/', category: 'funding' },
  { name: 'Axios', url: 'https://api.axios.com/feed/', category: 'tech' },
  { name: 'Semafor', url: 'https://www.semafor.com/rss.xml', category: 'tech' },
  { name: 'Sifted', url: 'https://sifted.eu/feed', category: 'startups' },
  { name: 'Tech.eu', url: 'https://tech.eu/feed/', category: 'startups' },

  // Israel, Korea, China, India, Britain, the Nordics and European biotech and space: raises there were being missed
  { name: 'Globes', url: 'https://en.globes.co.il/WebService/Rss/RssFeeder.asmx/FeederNode?iID=1725', category: 'startups' },
  { name: 'BioSpace', url: 'https://www.biospace.com/all-news.rss', category: 'startups' },
  { name: 'Fortune', url: 'https://fortune.com/feed/', category: 'startups' },
  { name: 'BusinessKorea', url: 'https://www.businesskorea.co.kr/rss/allArticle.xml', category: 'startups' },
  { name: 'The Korea Herald', url: 'https://www.koreaherald.com/rss/newsAll', category: 'startups' },
  { name: 'Pandaily', url: 'https://pandaily.com/feed/', category: 'startups' },
  { name: 'TechNode', url: 'https://technode.com/feed/', category: 'startups' },
  { name: 'Entrackr', url: 'https://entrackr.com/rss', category: 'startups' },
  { name: 'UKTN', url: 'https://www.uktech.news/feed', category: 'startups' },
  { name: 'BusinessCloud', url: 'https://businesscloud.co.uk/feed/', category: 'startups' },
  { name: 'Maddyness UK', url: 'https://www.maddyness.com/uk/feed/', category: 'startups' },
  { name: 'ArcticStartup', url: 'https://arcticstartup.com/feed/', category: 'startups' },
  { name: 'Silicon Canals', url: 'https://siliconcanals.com/feed/', category: 'startups' },
  { name: 'Labiotech', url: 'https://www.labiotech.eu/feed/', category: 'startups' },
  { name: 'EE News Europe', url: 'https://www.eenewseurope.com/en/feed/', category: 'startups' },
  { name: 'European Spaceflight', url: 'https://europeanspaceflight.com/feed/', category: 'startups' },
  { name: 'SpaceWatch Global', url: 'https://spacewatch.global/feed/', category: 'startups' },
];

// Companies are now tracked via MASTER_COMPANY_LIST (690+ companies with aliases)

// Text as a reader should see it: codes such as &#8217; turned into characters,
// tags and angle brackets taken out.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026', eacute: '\u00e9', uuml: '\u00fc', ouml: '\u00f6', auml: '\u00e4' };
function plain(s) {
  const code = (n) => { try { return String.fromCodePoint(n); } catch (e) { return ''; } };
  const decode = (x) => x
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => code(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => code(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => (n.toLowerCase() in ENTITIES ? ENTITIES[n.toLowerCase()] : m));
  return decode(decode(String(s || ''))).replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
}

// Simple parser for the two feed formats in use: RSS (<item>) and Atom (<entry>)
function parseRSS(xml) {
  const items = [];
  const itemRegex = /<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g;
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const itemXml = match[2];

    const getTag = (tag) => {
      const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`);
      const m = itemXml.match(regex);
      return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : '';
    };
    const href = () => {
      const links = itemXml.match(/<link\s[^>]*>/g) || [];
      const best = links.find(l => /rel=["']alternate["']/.test(l)) || links.find(l => !/rel=/.test(l)) || links[0] || '';
      const m = best.match(/href=["']([^"']+)["']/);
      return m ? m[1] : '';
    };

    items.push({
      title: plain(getTag('title')),
      link: plain(getTag('link') || href()),
      description: plain(getTag('description') || getTag('summary') || getTag('content')).substring(0, 300),
      pubDate: getTag('pubDate') || getTag('published') || getTag('updated') || getTag('dc:date'),
      category: plain(getTag('category'))
    });
  }

  return items;
}

// Fetch a single RSS feed
function fetchFeed(feed, hops = 0) {
  return new Promise((resolve, reject) => {
    const url = new URL(feed.url);
    const client = url.protocol === 'https:' ? https : http;

    const options = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      headers: {
        'User-Agent': 'InnovatorsLeague-Bot/1.0 (https://paleofaire.github.io/innovators-league/)',
        'Accept': 'application/rss+xml, application/xml, text/xml'
      },
      timeout: 20000
    };

    const req = client.get(options, (res) => {
      // Handle redirects, including those that give only a path
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (hops >= 5) { reject(new Error('Too many redirects')); return; }
        const newFeed = { ...feed, url: new URL(res.headers.location, feed.url).href };
        fetchFeed(newFeed, hops + 1).then(resolve).catch(reject);
        return;
      }

      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }

      res.setEncoding('utf8');
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const items = parseRSS(data);
          resolve(items.map(item => ({
            ...item,
            source: feed.name,
            feedCategory: feed.category
          })));
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
  });
}

// Check if article mentions a tracked company (now uses MASTER_COMPANY_LIST with aliases)
function mentionsTrackedCompany(article) {
  const text = `${article.title} ${article.description}`;
  const matches = mentionsCompany(text);

  if (matches.length > 0) {
    // Return the first matched company name
    return matches[0].name;
  }
  return null;
}

// Get all matched companies for an article (for multi-company articles)
function getAllMatchedCompanies(article) {
  const text = `${article.title} ${article.description}`;
  return mentionsCompany(text);
}

// Categorize article type. Whole words only: "reactor" holds "cto" and "SpaceX" holds "spac".
function categorizeArticle(article) {
  const text = `${article.title} ${article.description}`.toLowerCase();

  if (/\b(raises?|raised|raising|funding|valuation|series [a-k])\b/.test(text)) return 'funding';
  if (/\b(contracts?|awards?|awarded|pentagon|dod|idiq)\b/.test(text)) return 'contract';
  if (/\b(patents?|patented|invention)\b/.test(text)) return 'patent';
  if (/\b(hires?|hired|appoints?|appointed|names? new|ceo|cto)\b/.test(text)) return 'hire';
  if (/\b(ipo|spac|goes public|going public|go public|public listing|lists on)\b/.test(text)) return 'ipo';
  if (/\b(launch(es|ed)?|tests?|tested|milestones?|first flight|criticality)\b/.test(text)) return 'milestone';
  return 'news';
}

// ─── Quality filters (added Round 6 to fix garbage in Live Signals) ───

// Garbage article detector: shopping, reviews, listicles, promotional content
// that occasionally gets matched to frontier tech company names by accident.
function isGarbageArticle(article) {
  const text = `${article.title || ''} ${article.description || ''}`.toLowerCase();
  const garbageKeywords = [
    'coupon', 'discount', 'promo code', 'promo', 'sale', 'deal of the day',
    'best of ', 'review:', 'review |', 'how to', 'guide to', 'tips', 'tricks',
    'shopping', 'flash sale', 'amazon prime', 'save $', 'save on',
    'top 10 ', 'listicle', 'everything we know', 'hands on', 'hands-on',
    'unboxing', 'gift guide', 'best gifts', 'black friday', 'cyber monday',
    'amazon alexa', 'roku', 'netflix', 'spotify playlist'
  ];
  return garbageKeywords.some(k => text.includes(k));
}

// Frontier-tech relevance: article must cover a topic relevant to our sectors
function isFrontierTechRelevant(article) {
  const text = `${article.title || ''} ${article.description || ''}`.toLowerCase();
  const relevantTerms = [
    // Space
    'space', 'spacecraft', 'launch', 'satellite', 'orbital', 'rocket', 'propulsion',
    // Defense
    'defense', 'pentagon', 'dod', 'military', 'weapon', 'drone', 'uav', 'counter-drone',
    'hypersonic', 'autonomous', 'ev-tol', 'evtol', 'uas',
    // Nuclear / Energy
    'nuclear', 'reactor', 'fusion', 'fission', 'uranium', 'smr', 'microreactor',
    'clean energy', 'grid', 'geothermal', 'hydrogen',
    // AI / Quantum
    'ai ', 'artificial intelligence', 'quantum', 'llm', 'machine learning', 'foundation model',
    'gpu', 'chips', 'semiconductor', 'silicon', 'tpu',
    // Biotech
    'biotech', 'genomics', 'fda ', 'clinical trial', 'crispr', 'therapeutics',
    'drug discovery', 'pharma ',
    // Robotics / Manufacturing
    'robotics', 'robot', 'manufacturing', 'automation',
    // Business signals
    'raises ', 'raised ', 'funding round', 'ipo', 'acquisition', 'series ',
    'contract award', 'wins contract', 'federal contract'
  ];
  return relevantTerms.some(t => text.includes(t));
}

// Impact, read from the headline: HIGH = a company event that matters by itself
// (money raised, billions, a sale, a listing, a contract won, a regulator's yes);
// MEDIUM = a smaller one.
function estimateImpact(article) {
  const title = (article.title || '').toLowerCase();
  if (!isFrontierTechRelevant(article)) return 'low';
  const money = '[$€£]\\s?\\d[\\d.,]*\\s?';
  const billions = new RegExp(`${money}(b|bn|billion)\\b`).test(title);
  const millions = new RegExp(`${money}(m|mn|million)\\b`).test(title);
  const raised = (billions || millions) && /\b(raises?|raised|secures?|lands?|closes?|bags?|nabs?|scores?|round|series [a-k])\b/.test(title);
  if (billions || raised
    || /\b(files? for ipo|ipo|goes public|acquires?|acquired|acquisitions?|merger|to buy|series [b-k])\b/.test(title)
    || /\b(wins?|won|awarded)\b.*\b(contract|order|deal)\b/.test(title)
    || /\b(fda|faa|fcc|nrc)\b.*\b(approv\w+|clears?|cleared|authoriz\w+|licen[cs]es?|permits?|certif\w+)\b/.test(title)
    || /\b(breakthrough designation|phase (3|iii)|criticality|first orbital)\b/.test(title)) return 'high';
  if (millions || /\b(partnership|partners|expansion|expands?|launch(es|ed)?|static fire|first flight|milestone|opens?|orders?|contract|deal|factory|plant|delivers?|series a)\b/.test(title)) return 'medium';
  return 'low';
}

// The day a story ran. A plain date: "1h ago" would still say so tomorrow.
function formatRelativeTime(dateStr) {
  const date = new Date(dateStr);
  return isNaN(date) ? '' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

async function main() {
  const stats = getStats();
  console.log('='.repeat(60));
  console.log('RSS News Aggregator for The Innovators League');
  console.log('='.repeat(60));
  console.log(`Monitoring ${RSS_FEEDS.length} feeds for ${stats.totalCompanies} companies`);
  console.log(`Search terms: ${stats.totalSearchTerms} (including aliases)`);
  console.log(`Sectors covered: ${stats.sectors.join(', ')}`);
  console.log(`Date: ${new Date().toISOString()}`);
  console.log('='.repeat(60));

  // Every site once, eight at a time
  const results = new Array(RSS_FEEDS.length);
  let next = 0;
  const worker = async () => {
    while (next < RSS_FEEDS.length) {
      const i = next++;
      try {
        results[i] = { articles: await fetchFeed(RSS_FEEDS[i]), error: null };
      } catch (e) {
        results[i] = { articles: [], error: e.message };
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));

  // Stories of the past 30 days; the same story from two feeds counts once
  const allArticles = [];
  const seenLinks = new Set();
  const oldest = Date.now() - 30 * 86400000;
  const sources = RSS_FEEDS.map((feed, i) => {
    const { articles, error } = results[i];
    const days = articles.map(a => new Date(a.pubDate).getTime()).filter(d => !isNaN(d) && d < Date.now() + 86400000);
    const newest = days.length ? new Date(Math.max(...days)).toISOString().slice(0, 10) : null;
    console.log(`  ${feed.name}: ${error ? 'Error: ' + error : articles.length + ' articles, newest ' + newest}`);
    for (const a of articles) {
      const when = new Date(a.pubDate).getTime();
      const key = a.link.split('?')[0].replace(/\/$/, '');
      const head = a.title.toLowerCase();
      if (!a.title || !key || seenLinks.has(key) || seenLinks.has(head) || (!isNaN(when) && when < oldest)) continue;
      seenLinks.add(key).add(head);
      allArticles.push(a);
    }
    return { source: feed.name, items: articles.length, newest, error };
  });

  // Stories read on earlier runs stay for 14 days. A busy feed holds less than a day's stories, so without this
  // a story could come and go between two runs. They go through the matching below again, so a later rule applies.
  const fetched = allArticles.length;
  try {
    for (const a of JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'news_raw.json'), 'utf8'))) {
      const key = (a.link || '').split('?')[0].replace(/\/$/, '');
      const head = (a.title || '').toLowerCase();
      if (!key || !head || seenLinks.has(key) || seenLinks.has(head) || !(new Date(a.pubDate).getTime() > Date.now() - 14 * 86400000)) continue;
      seenLinks.add(key).add(head);
      allArticles.push(a);
    }
  } catch (e) { /* no earlier file */ }

  console.log(`\nTotal articles: ${fetched} fetched, ${allArticles.length - fetched} kept from earlier runs`);

  // Filter for tracked companies + apply quality gates
  const relevantArticles = [];
  let garbageDropped = 0;
  let irrelevantDropped = 0;
  let bodyOnlyDropped = 0;
  for (const article of allArticles) {
    // Quality gate 1: drop garbage (shopping, reviews, listicles)
    if (isGarbageArticle(article)) { garbageDropped++; continue; }

    // Quality gate 2: must be frontier-tech-relevant
    if (!isFrontierTechRelevant(article)) { irrelevantDropped++; continue; }

    const matches = getAllMatchedCompanies(article);
    if (matches.length === 0) continue;

    // Quality gate 3: the matched company must appear in the TITLE, not just body.
    // This eliminates "Durin" being matched to an Uplift Desk coupons article or
    // Abridge medical-AI article that happens to contain the word "infrastructure".
    // Whole-word match against the title; a one-word name only as a name.
    const titleMatch = matches.find(m => nameAppearsIn(article.title || '', m.name));
    if (!titleMatch) { bodyOnlyDropped++; continue; }

    // Reorder so the title-matched company is first
    const ordered = [titleMatch, ...matches.filter(m => m.name !== titleMatch.name)];

    relevantArticles.push({
        ...article,
        matchedCompany: ordered[0].name,
        matchedCompanies: ordered.map(m => m.name),
        sectors: [...new Set(ordered.map(m => m.sector))],
        type: categorizeArticle(article),
        impact: estimateImpact(article),
        time: formatRelativeTime(article.pubDate)
      });
  }

  console.log(`Relevant articles (tracked + quality-gated): ${relevantArticles.length}`);
  console.log(`  Dropped: ${garbageDropped} garbage, ${irrelevantDropped} irrelevant, ${bodyOnlyDropped} body-only match`);

  // Sort by date (most recent first)
  relevantArticles.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

  // Save raw data
  const dataDir = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  fs.writeFileSync(
    path.join(dataDir, 'news_raw.json'),
    JSON.stringify(relevantArticles, null, 2)
  );

  fs.writeFileSync(
    path.join(dataDir, 'news_sources_status.json'),
    JSON.stringify({ generated_at: new Date().toISOString(), sources }, null, 1)
  );

  // Generate signals format for COMPANY_SIGNALS: the newest 60, three a company at most
  // and only companies a reader can open on the site
  const inDatabase = new Set(Array.from(fs.readFileSync(path.join(__dirname, '..', 'data.js'), 'utf8').matchAll(/^\s+"?name"?: "([^"]+)",?$/gm), m => m[1]));
  const perCompany = {};
  const shown = relevantArticles.filter(a => inDatabase.has(a.matchedCompany)).filter(a => (perCompany[a.matchedCompany] = (perCompany[a.matchedCompany] || 0) + 1) <= 3);
  const signals = shown.slice(0, 60).map((article, index) => ({
    id: Date.now() + index,
    type: article.type,
    company: article.matchedCompany,
    headline: article.title.substring(0, 120),
    source: article.source,
    time: article.time,
    impact: article.impact,
    unread: index < 5,
    link: article.link
  }));

  // Generate JS snippet
  const jsOutput = `// Auto-generated news signals
// Last updated: ${new Date().toISOString()}
const COMPANY_SIGNALS_AUTO = ${JSON.stringify(signals, null, 2)};
`;

  fs.writeFileSync(
    path.join(dataDir, 'news_signals_auto.js'),
    jsOutput
  );

  console.log(`\nSaved ${signals.length} signals to data/news_signals_auto.js`);
  console.log('='.repeat(60));
  console.log('Done!');
  console.log('='.repeat(60));

  // Output summary
  if (relevantArticles.length > 0) {
    console.log('\nTop 5 Recent Stories:');
    relevantArticles.slice(0, 5).forEach((a, i) => {
      console.log(`${i + 1}. [${a.matchedCompany}] ${a.title.substring(0, 60)}...`);
    });
  }
}

main().catch(console.error);
