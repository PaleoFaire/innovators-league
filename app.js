// ─── AUTH HELPERS ───
function isInROS50(companyName) {
  // Check IL30 first, fall back to INNOVATOR_50
  if (typeof INNOVATORS_LEAGUE_30 !== 'undefined') {
    return INNOVATORS_LEAGUE_30.includes(companyName);
  }
  if (typeof INNOVATOR_50 === 'undefined') return false;
  return INNOVATOR_50.some(i => i.company === companyName);
}

// ─── CANONICAL COMPANY NAME RESOLVER ───
// Signal datasets (GOV_CONTRACTS, SAM_CONTRACTS, PATENT_INTEL, ALT_DATA_SIGNALS,
// FUNDING_TRACKER, NEWS_FEED, …) sometimes use shorthand or legacy names that
// don't exactly match a COMPANIES entry ("Anduril" vs "Anduril Industries").
// resolveCompanyName() maps any such alias to its canonical COMPANIES name so
// joins and click-through modals stop silently failing.
// A `null` mapping means the name is deliberately out of universe (public
// mega-caps, untracked startups) — render those as plain text, never as a
// dead click target.
const COMPANY_NAME_ALIASES = {
  // dataset shorthand        → canonical COMPANIES name
  'Anduril': 'Anduril Industries',
  'Varda Space': 'Varda Space Industries',
  'Palantir Technologies': 'Palantir',
  'Helion Energy': 'Helion',
  'Cuby': 'Cuby Technologies',
  // Out-of-universe names used by signal datasets (not in COMPANIES)
  'AMD': null, 'Anthropic': null, 'Anysphere': null, 'Bear Robotics': null,
  'BlackSky': null, 'Boston Dynamics': null, 'Capella Space': null,
  'Cohere': null, 'Databricks': null, 'Dunia': null, 'ElevenLabs': null,
  'Flexport': null, 'Ginkgo Bioworks': null, 'Groq': null, 'H Company': null,
  'Hive AI': null, 'Hugging Face': null, 'Humane': null,
  'Kodiak Robotics': null, 'Labelbox': null, 'Matter': null,
  'Mistral AI': null, 'Modal': null, 'Multiverse Computing': null,
  'NVIDIA': null, 'OpenAI': null, 'Orbit2Orbit': null, 'Phospho': null,
  'Rain AI': null, 'Rainbow Robotics': null, 'Rebellion Defense': null,
  'SHIELD Technology Partners': null, 'Safe Superintelligence': null,
  'Sakana AI': null, 'Sift': null, 'Stripe': null, 'Summit Nanotech': null,
  'Synthesis': null, 'Tempus AI': null, 'Teralta': null,
  'Terran Orbital': null, 'Tesla': null, 'Truemed': null,
  'Vayu Robotics': null, 'Watershed': null, 'Zoox': null,
};

// Common corporate suffixes for the last-resort fallback match. Only applied
// when the stripped form is unambiguous across the whole COMPANIES universe.
const COMPANY_NAME_SUFFIX_RE = /\s+(industries|technologies|technology|systems|robotics|aerospace|energy|labs|inc\.?|corp\.?)$/i;

let __companyNameIndex = null;
function __getCompanyNameIndex() {
  if (__companyNameIndex) return __companyNameIndex;
  const byLower = new Map();      // lowercased canonical name → canonical name
  const byStripped = new Map();   // suffix-stripped lowercase → canonical name (false = ambiguous)
  (typeof COMPANIES !== 'undefined' ? COMPANIES : []).forEach(c => {
    const lower = c.name.toLowerCase();
    byLower.set(lower, c.name);
    const stripped = lower.replace(COMPANY_NAME_SUFFIX_RE, '').trim();
    if (stripped && stripped !== lower) {
      byStripped.set(stripped, byStripped.has(stripped) ? false : c.name);
    }
  });
  __companyNameIndex = { byLower, byStripped };
  return __companyNameIndex;
}

function resolveCompanyName(name) {
  if (!name || typeof COMPANIES === 'undefined') return null;
  const idx = __getCompanyNameIndex();
  const lower = String(name).toLowerCase();
  // 1. Exact / case-insensitive match against COMPANIES
  const exact = idx.byLower.get(lower);
  if (exact) return exact;
  // 2. Explicit alias map (null = known out-of-universe)
  if (Object.prototype.hasOwnProperty.call(COMPANY_NAME_ALIASES, name)) {
    return COMPANY_NAME_ALIASES[name];
  }
  // 3. Strip-suffix fallback, both directions, only when unambiguous:
  //    dataset "Foo Industries" → canonical "Foo"
  const stripped = lower.replace(COMPANY_NAME_SUFFIX_RE, '').trim();
  if (stripped !== lower) {
    const hit = idx.byLower.get(stripped);
    if (hit) return hit;
  }
  //    dataset "Foo" → canonical "Foo Industries" (unique stripped form only)
  const suffixHit = idx.byStripped.get(lower);
  if (suffixHit) return suffixHit;
  return null;
}
window.resolveCompanyName = resolveCompanyName;

// Cached canonical-name set for the "Has Gov Contracts" joins.
function getGovContractCompanySet() {
  if (typeof GOV_CONTRACTS === 'undefined') return new Set();
  if (!getGovContractCompanySet._cache) {
    getGovContractCompanySet._cache = new Set(
      GOV_CONTRACTS.map(g => resolveCompanyName(g.company) || g.company)
    );
  }
  return getGovContractCompanySet._cache;
}

// ─── COUNTRY MAPPING ───
// US state codes
const US_STATES = new Set([
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID',
  'IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS',
  'MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK',
  'OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC'
]);

// State code to full name mapping
const STATE_NAMES = {
  'AL': 'Alabama', 'AK': 'Alaska', 'AZ': 'Arizona', 'AR': 'Arkansas',
  'CA': 'California', 'CO': 'Colorado', 'CT': 'Connecticut', 'DE': 'Delaware',
  'FL': 'Florida', 'GA': 'Georgia', 'HI': 'Hawaii', 'ID': 'Idaho',
  'IL': 'Illinois', 'IN': 'Indiana', 'IA': 'Iowa', 'KS': 'Kansas',
  'KY': 'Kentucky', 'LA': 'Louisiana', 'ME': 'Maine', 'MD': 'Maryland',
  'MA': 'Massachusetts', 'MI': 'Michigan', 'MN': 'Minnesota', 'MS': 'Mississippi',
  'MO': 'Missouri', 'MT': 'Montana', 'NE': 'Nebraska', 'NV': 'Nevada',
  'NH': 'New Hampshire', 'NJ': 'New Jersey', 'NM': 'New Mexico', 'NY': 'New York',
  'NC': 'North Carolina', 'ND': 'North Dakota', 'OH': 'Ohio', 'OK': 'Oklahoma',
  'OR': 'Oregon', 'PA': 'Pennsylvania', 'RI': 'Rhode Island', 'SC': 'South Carolina',
  'SD': 'South Dakota', 'TN': 'Tennessee', 'TX': 'Texas', 'UT': 'Utah',
  'VT': 'Vermont', 'VA': 'Virginia', 'WA': 'Washington', 'WV': 'West Virginia',
  'WI': 'Wisconsin', 'WY': 'Wyoming', 'DC': 'Washington D.C.'
};

// Unambiguous international codes (no US state conflict).
// Expanded in Round 7n to cover every non-US code actually used in COMPANIES.
const INTL_CODES = {
  // Canada — all province variants are suffixed -CAN so they never
  // collide with US state codes. Plain "CA" stays ambiguous (California
  // vs Canada) and is resolved from the location string below.
  'CA-CAN': 'Canada', 'ON-CAN': 'Canada', 'QC-CAN': 'Canada',
  'BC-CAN': 'Canada', 'NB-CAN': 'Canada', 'AB-CAN': 'Canada',
  'MB-CAN': 'Canada', 'SK-CAN': 'Canada', 'NS-CAN': 'Canada',
  'NL-CAN': 'Canada', 'PE-CAN': 'Canada',
  // Europe
  'UK': 'United Kingdom', 'GB': 'United Kingdom',
  'FR': 'France', 'CH': 'Switzerland', 'NL': 'Netherlands',
  'SE': 'Sweden', 'FI': 'Finland', 'NO': 'Norway', 'DK': 'Denmark',
  'ES': 'Spain', 'IT': 'Italy', 'PL': 'Poland', 'EE': 'Estonia',
  'PT': 'Portugal', 'CZ': 'Czech Republic', 'AT': 'Austria',
  'BE': 'Belgium', 'GR': 'Greece', 'BG': 'Bulgaria',
  'LT': 'Lithuania', 'LV': 'Latvia', 'RO': 'Romania', 'HU': 'Hungary',
  'HR': 'Croatia', 'SI': 'Slovenia', 'SK': 'Slovakia',
  'IE': 'Ireland', 'IS': 'Iceland', 'LU': 'Luxembourg',
  // Asia / Pacific
  'JP': 'Japan', 'KR': 'South Korea', 'TW': 'Taiwan',
  'SG': 'Singapore', 'AU': 'Australia', 'NZ': 'New Zealand',
  'HK': 'Hong Kong', 'MY': 'Malaysia', 'TH': 'Thailand',
  'PH': 'Philippines', 'VN': 'Vietnam',
  // NOTE: 'ID' (Indonesia) deliberately omitted — conflicts with Idaho US
  // state code. Falls through to location-string lookup which has "Indonesia".
  // Middle East / Africa
  'AE': 'UAE', 'SA': 'Saudi Arabia', 'TR': 'Turkey',
  'QA': 'Qatar', 'KW': 'Kuwait', 'BH': 'Bahrain', 'OM': 'Oman',
  'JO': 'Jordan', 'LB': 'Lebanon', 'EG': 'Egypt',
  'ZA': 'South Africa', 'NG': 'Nigeria', 'KE': 'Kenya',
  // NOTE: 'MA' (Morocco) deliberately omitted — conflicts with Massachusetts.
  // Americas (non-US)
  'BR': 'Brazil', 'MX': 'Mexico', 'CL': 'Chile',
  // NOTE: 'CO' (Colombia) deliberately omitted — conflicts with Colorado.
  // Former Soviet
  'UA': 'Ukraine',
};

// Location-string keywords — resolve ambiguous US state codes (CA=California
// vs Canada, DE=Delaware vs Germany, IN=Indiana vs India, AR=Arkansas vs
// Argentina) AND catch companies whose state field is "INT"/"International"/"".
// Ordering matters only for the substring fallback; exact-tail matches win
// first and are unambiguous.
const LOCATION_COUNTRIES = {
  // Canada / UK variants
  'Canada': 'Canada',
  'United Kingdom': 'United Kingdom', 'UK': 'United Kingdom',
  'Scotland': 'United Kingdom', 'England': 'United Kingdom',
  'Wales': 'United Kingdom', 'Northern Ireland': 'United Kingdom',
  // Europe
  'Germany': 'Germany', 'France': 'France', 'Switzerland': 'Switzerland',
  'Netherlands': 'Netherlands', 'Sweden': 'Sweden', 'Finland': 'Finland',
  'Norway': 'Norway', 'Denmark': 'Denmark', 'Spain': 'Spain', 'Italy': 'Italy',
  'Poland': 'Poland', 'Estonia': 'Estonia', 'Portugal': 'Portugal',
  'Czech Republic': 'Czech Republic', 'Czechia': 'Czech Republic',
  'Austria': 'Austria', 'Belgium': 'Belgium', 'Greece': 'Greece',
  'Bulgaria': 'Bulgaria', 'Lithuania': 'Lithuania', 'Latvia': 'Latvia',
  'Romania': 'Romania', 'Hungary': 'Hungary', 'Croatia': 'Croatia',
  'Slovenia': 'Slovenia', 'Slovakia': 'Slovakia',
  'Ireland': 'Ireland', 'Iceland': 'Iceland', 'Luxembourg': 'Luxembourg',
  // Americas
  'Argentina': 'Argentina', 'Brazil': 'Brazil', 'Mexico': 'Mexico',
  'Chile': 'Chile', 'Colombia': 'Colombia',
  // Asia / Pacific
  'India': 'India', 'Japan': 'Japan',
  'South Korea': 'South Korea', 'Korea': 'South Korea',
  'Taiwan': 'Taiwan', 'Singapore': 'Singapore',
  'Australia': 'Australia', 'New Zealand': 'New Zealand',
  'Hong Kong': 'Hong Kong', 'Malaysia': 'Malaysia', 'Thailand': 'Thailand',
  'Philippines': 'Philippines', 'Vietnam': 'Vietnam', 'Indonesia': 'Indonesia',
  // Middle East / Africa
  'Israel': 'Israel', 'UAE': 'UAE', 'Abu Dhabi': 'UAE', 'Dubai': 'UAE',
  'Saudi Arabia': 'Saudi Arabia', 'Turkey': 'Turkey',
  'Qatar': 'Qatar', 'Kuwait': 'Kuwait', 'Bahrain': 'Bahrain', 'Oman': 'Oman',
  'Jordan': 'Jordan', 'Lebanon': 'Lebanon', 'Egypt': 'Egypt',
  'South Africa': 'South Africa', 'Nigeria': 'Nigeria', 'Kenya': 'Kenya',
  'Morocco': 'Morocco',
  // Former Soviet
  'Ukraine': 'Ukraine',
};

function getCountry(stateCode, location) {
  var loc = (location || '').trim();

  // Step 1: location-string exact-segment match wins. We split on commas
  // and check each trimmed segment against LOCATION_COUNTRIES, so
  // "Tokyo, Japan" → "Japan" ✓ and "South Jordan, UT" → no match (neither
  // "South Jordan" nor "UT" is a country). Single-word locations like
  // "Singapore" are treated as a single segment. No substring matching —
  // that was causing false positives like "Jordan" in "South Jordan".
  if (loc) {
    var parts = loc.split(',');
    for (var p = 0; p < parts.length; p++) {
      var seg = parts[p].trim();
      if (seg && LOCATION_COUNTRIES[seg]) return LOCATION_COUNTRIES[seg];
    }
  }

  // Step 2: unambiguous state/country code
  if (INTL_CODES[stateCode]) return INTL_CODES[stateCode];

  // Step 3: default US (every US state code + any ambiguous code that
  // didn't match a country keyword above)
  return 'United States';
}

// ─── COMPANY WEBSITE DIRECTORY ───
const COMPANY_WEBSITES = {
  "Anduril Industries": "https://www.anduril.com",
  "Shield AI": "https://www.shield.ai",
  "Epirus": "https://www.epirusinc.com",
  "Saronic": "https://www.saronic.com",
  "SpaceX": "https://www.spacex.com",
  "Boom Supersonic": "https://boomsupersonic.com",
  "Hermeus": "https://www.hermeus.com",
  "Venus Aerospace": "https://www.venusaero.com",
  "Castelion": "https://www.castelion.com",
  "Hadrian": "https://www.hadrian.co",
  "Palantir": "https://www.palantir.com",
  "Scale AI": "https://scale.com",
  "Relativity Space": "https://www.relativityspace.com",
  "Rocket Lab": "https://www.rocketlabusa.com",
  "Impulse Space": "https://www.impulsespace.com",
  "Varda Space Industries": "https://www.varda.com",
  "Astranis": "https://www.astranis.com",
  "Planet Labs": "https://www.planet.com",
  "Joby Aviation": "https://www.jobyaviation.com",
  "Archer Aviation": "https://www.archer.com",
  "Lilium": "https://www.lilium.com",
  "Skydio": "https://www.skydio.com",
  "Zipline": "https://www.flyzipline.com",
  "Saildrone": "https://www.saildrone.com",
  "Figure": "https://www.figure.ai",
  "Physical Intelligence": "https://www.physicalintelligence.company",
  "Agility Robotics": "https://www.agilityrobotics.com",
  "Apptronik": "https://www.apptronik.com",
  "Covariant": "https://covariant.ai",
  "Boston Dynamics": "https://www.bostondynamics.com",
  "Commonwealth Fusion Systems": "https://cfs.energy",
  "Helion": "https://www.helionenergy.com",
  "Oklo": "https://oklo.com",
  "Radiant": "https://www.radiantnuclear.com",
  "Kairos Power": "https://kairospower.com",
  "TerraPower": "https://www.terrapower.com",
  "NuScale Power": "https://www.nuscalepower.com",
  "Fervo Energy": "https://fervoenergy.com",
  "Solugen": "https://www.solugen.com",
  "KoBold Metals": "https://www.koboldmetals.com",
  "Heirloom Carbon": "https://www.heirloomcarbon.com",
  "Terraform Industries": "https://www.terraformindustries.com",
  "Cerebras": "https://www.cerebras.net",
  "Groq": "https://groq.com",
  "Lightmatter": "https://lightmatter.co",
  "Etched": "https://www.etched.com",
  "OpenAI": "https://openai.com",
  "Anthropic": "https://www.anthropic.com",
  "Neuralink": "https://neuralink.com",
  "Waymo": "https://waymo.com",
  "Zoox": "https://zoox.com",
  "Applied Intuition": "https://www.appliedintuition.com",
  "Flexport": "https://www.flexport.com",
  "Gecko Robotics": "https://www.geckorobotics.com",
  "Machina Labs": "https://www.machinalabs.ai",
  "Bedrock Robotics": "https://www.bedrockrobotics.ai",
  "GrayMatter Robotics": "https://www.graymatter-robotics.com",
  "Collaborative Robotics": "https://www.collaborativerobotics.com",
  "Pano AI": "https://www.pano.ai",
  "AiDash": "https://www.aidash.com",
  "Multiply Labs": "https://www.multiplylabs.com",
  "Cobod": "https://cobod.com",
  "Mighty Buildings": "https://www.mightybuildings.com",
  "ICON Technology": "https://www.iconbuild.com",
  "AstroForge": "https://www.astroforge.io",
  "Muon Space": "https://www.muonspace.com",
  "Axiom Space": "https://www.axiomspace.com",
  "Sierra Space": "https://www.sierraspace.com",
  "Valar Atomics": "https://www.valaratomics.com",
  "Deep Fission": "https://www.deepfission.com",
  "Pacific Fusion": "https://www.pacificfusion.com",
  "Xcimer Energy": "https://www.xcimer.com",
  "Zap Energy": "https://www.zapenergy.com",
  "PsiQuantum": "https://www.psiquantum.com",
  "IonQ": "https://ionq.com",
  "Rigetti Computing": "https://www.rigetti.com",
  "Colossal Biosciences": "https://colossal.com",
  "Retro Biosciences": "https://retro.bio",
  "NewLimit": "https://www.newlimit.com",
  "Neros": "https://www.neros.tech",
  "Chaos Industries": "https://www.chaosindustries.com",
  "Picogrid": "https://picogrid.com",
  "Skild AI": "https://www.skild.ai",
  "Gecko Robotics": "https://www.geckorobotics.com",
  "Antora Energy": "https://www.antoraenergy.com",
  "Koloma": "https://www.koloma.com",
  "Crusoe Energy": "https://www.crusoeenergy.com",
  "Form Energy": "https://formenergy.com",
  "Helion Energy": "https://www.helionenergy.com",
  "Orangewood Labs": "https://www.orangewood.co",
  "Trilobio": "https://www.trilobio.com",
  "Starpath Robotics": "https://www.starpathrobotics.com",
  "SafeAI": "https://www.safeai.ai",
  "RIOS Intelligent Machines": "https://www.rios.ai",
  "Orbital Composites": "https://www.orbitalcomposites.com"
};

function getCompanyWebsite(companyName) {
  return COMPANY_WEBSITES[companyName] || '';
}

// ─── MAFIA LOOKUP ───
//
// Round 7m helper: the curated FOUNDER_MAFIAS is an object keyed by mafia
// name; the auto-generated FOUNDER_MAFIAS_AUTO is an array of
// {mafia, count, companies:[{company,sector,totalRaised,valuation}],description}.
// Adapt the auto form into the curated object shape, then merge with
// curated-wins so hand-curated detail (founders, color, icon) is preserved.
function getMergedMafias() {
  var curated = (typeof FOUNDER_MAFIAS !== 'undefined') ? FOUNDER_MAFIAS : {};
  var auto = getAutoGlobal('FOUNDER_MAFIAS_AUTO');
  if (!Array.isArray(auto) || !auto.length) return curated;
  var adapted = {};
  auto.forEach(function(m) {
    if (!m || !m.mafia) return;
    adapted[m.mafia] = {
      icon: '🧑‍💻',
      color: '#6b7280',
      description: m.description || '',
      companies: (m.companies || []).map(function(c) {
        return { company: c.company, founders: 'Auto-detected from founder/description keywords' };
      }),
      autoGenerated: true
    };
  });
  return (typeof mergeAutoObj === 'function') ? mergeAutoObj(curated, adapted) : curated;
}

function getCompanyMafias(companyName) {
  var source = (typeof getMergedMafias === 'function') ? getMergedMafias() : (typeof FOUNDER_MAFIAS !== 'undefined' ? FOUNDER_MAFIAS : {});
  if (!source) return [];
  const results = [];
  for (const [mafiaName, data] of Object.entries(source)) {
    const match = data.companies.find(c => c.company === companyName);
    if (match) {
      results.push({
        mafia: mafiaName,
        icon: data.icon,
        color: data.color,
        detail: match.founders
      });
    }
  }
  return results;
}

// Names of the companies in one curated founder network, for the filters.
function getFounderNetworkSet(network) {
  const net = (typeof FOUNDER_MAFIAS !== 'undefined') ? FOUNDER_MAFIAS[network] : null;
  return new Set(((net && net.companies) || []).map(c => c.company));
}

// ─── SIGNAL HELPERS ───
const SIGNAL_CONFIG = {
  hot:         { label: 'HOT', icon: '🔥', class: 'signal-hot' },
  rising:      { label: 'RISING', icon: '⚡', class: 'signal-rising' },
  stealth:     { label: 'STEALTH', icon: '👀', class: 'signal-stealth' },
  watch:       { label: 'WATCH', icon: '🔭', class: 'signal-watch' },
  established: { label: 'EST.', icon: '✓', class: 'signal-established' }
};

const SIGNAL_PRIORITY = { hot: 0, rising: 1, stealth: 2, watch: 3, established: 4 };

function renderSignalBadge(signal) {
  if (!signal || !SIGNAL_CONFIG[signal]) return '';
  const s = SIGNAL_CONFIG[signal];
  return `<span class="signal-badge ${s.class}">${s.icon} ${s.label}</span>`;
}

// ─── COMPANY STATUS CHIP ───
// Renders a status chip for any non-active company (ipo / acquired / dead /
// zombie) so exited or defunct companies never masquerade as live private
// investments. Returns '' for active companies.
function renderStatusChip(company) {
  if (!company || !company.status || company.status === 'active') return '';
  const esc = (typeof escapeHtml === 'function') ? escapeHtml : (s => String(s == null ? '' : s));
  const note = esc(company.statusNote || '');
  if (company.status === 'ipo') {
    const ticker = company.ticker ? ` (${esc(company.ticker)})` : '';
    return `<span class="status-chip status-ipo" title="${note}">PUBLIC${ticker}</span>`;
  }
  if (company.status === 'acquired') {
    const byRaw = company.acquirer || company.acquiredBy || '';
    // Acquirer strings can be long — keep the chip compact, full text in tooltip
    let by = String(byRaw).split(/[(,]/)[0].trim();
    if (by.length > 32) by = by.slice(0, 29) + '…';
    return `<span class="status-chip status-acquired" title="${esc(byRaw) || note}">ACQUIRED${by ? ` (${esc(by)})` : ''}</span>`;
  }
  if (company.status === 'dead') {
    return `<span class="status-chip status-dead" title="${note}">DEAD</span>`;
  }
  if (company.status === 'zombie') {
    return `<span class="status-chip status-zombie" title="${note}">ZOMBIE</span>`;
  }
  return '';
}
window.renderStatusChip = renderStatusChip;

// ─── INNOVATOR SCORE™ (Frontier Index — 6-dimension, 0-100 composite) ───
// Data: INNOVATOR_SCORES array with fields: company, techMoat, momentum,
//   teamPedigree, marketGravity, capitalEfficiency, govTraction, composite, tier, note

function getInnovatorScoreLabel(score) {
  if (!score) return { label: 'Unrated', class: 'unrated' };
  const c = score.composite || 0;
  if (c >= 90) return { label: 'Elite',       class: 'elite',       icon: '👑' };
  if (c >= 80) return { label: 'Exceptional', class: 'exceptional', icon: '🔥' };
  if (c >= 70) return { label: 'Leader',      class: 'leader',      icon: '⭐' };
  if (c >= 60) return { label: 'Strong',      class: 'strong',      icon: '⚡' };
  if (c >= 50) return { label: 'Promising',   class: 'promising',   icon: '📈' };
  if (c >= 40) return { label: 'Emerging',    class: 'emerging',    icon: '🌱' };
  return                { label: 'Early',      class: 'early',       icon: '🔬' };
}

function renderInnovatorScoreBadge(companyName) {
  const score = getInnovatorScore(companyName);
  if (!score) {
    return renderLegacyScoreBadge(companyName);
  }
  const { label, class: cls, icon } = getInnovatorScoreLabel(score);
  return `
    <span class="innovator-score-badge ${cls}" title="${label}: ${score.composite.toFixed(0)}/100 | Tech Moat: ${score.techMoat}/10 | Momentum: ${score.momentum}/10 | Team: ${score.teamPedigree}/10 | Market: ${score.marketGravity}/10">
      ${icon} ${score.composite.toFixed(0)} <span class="score-trend">${score.tier}</span>
    </span>
  `;
}

function renderInnovatorScoreDetail(companyName) {
  const score = getInnovatorScore(companyName);
  if (!score) return '';

  const { label, class: cls } = getInnovatorScoreLabel(score);

  // Lazy-load weekly history + digest for sparkline/delta/badge (fire-and-forget)
  if (WEEKLY_HISTORY_CACHE === null) { loadWeeklyHistory(); }
  if (WEEKLY_DIGEST_CACHE === null) { loadWeeklyDigest(); }

  const sparkline = renderSparkline(companyName, { width: 120, height: 30 });
  const deltaBadge = renderCompositeDelta(companyName, { size: 13 });
  const crossBadge = renderTierCrossingBadge(companyName);
  const trendRow = sparkline ? `
    <div style="display:flex;align-items:center;gap:10px;margin:8px 0 12px;padding:6px 10px;background:rgba(255,255,255,0.03);border-radius:8px;">
      <span style="font-size:10px;letter-spacing:1px;color:var(--text-muted);text-transform:uppercase;">26-week trend</span>
      ${sparkline}
      ${deltaBadge ? `<span style="font-size:10px;color:var(--text-muted);">this week</span>${deltaBadge}` : ''}
    </div>
  ` : '';

  return `
    <div class="innovator-score-detail">
      <div class="score-header">
        <span class="score-total ${cls}">${score.composite.toFixed(0)}</span>
        <span class="score-label">${label}${crossBadge}</span>
      </div>
      ${trendRow}
      <div class="score-dimensions">
        <div class="score-dim" title="Technical moat and defensibility">
          <span class="dim-label">Tech Moat</span>
          <div class="dim-bar"><div class="dim-fill momentum" style="width: ${score.techMoat * 10}%"></div></div>
          <span class="dim-value">${score.techMoat}/10</span>
        </div>
        <div class="score-dim" title="Growth trajectory and market activity">
          <span class="dim-label">Momentum</span>
          <div class="dim-bar"><div class="dim-fill market" style="width: ${score.momentum * 10}%"></div></div>
          <span class="dim-value">${score.momentum}/10</span>
        </div>
        <div class="score-dim" title="Leadership quality and execution">
          <span class="dim-label">Team</span>
          <div class="dim-bar"><div class="dim-fill team" style="width: ${score.teamPedigree * 10}%"></div></div>
          <span class="dim-value">${score.teamPedigree}/10</span>
        </div>
        <div class="score-dim" title="Market opportunity and positioning">
          <span class="dim-label">Market</span>
          <div class="dim-bar"><div class="dim-fill technology" style="width: ${score.marketGravity * 10}%"></div></div>
          <span class="dim-value">${score.marketGravity}/10</span>
        </div>
      </div>
      ${score.note ? `<div class="score-breakdown">${score.note}</div>` : ''}
    </div>
  `;
}

// Legacy scoring fallback for companies without Innovator Score
function getAverageScore(scores) {
  if (!scores) return 0;
  const vals = [scores.team, scores.traction, scores.techMoat, scores.market, scores.momentum].filter(v => v != null);
  return vals.length ? (vals.reduce((sum, v) => sum + v, 0) / vals.length) : 0;
}

function renderLegacyScoreBadge(companyName) {
  const company = typeof COMPANIES !== 'undefined' ? COMPANIES.find(c => c.name === companyName) : null;
  if (!company || !company.scores) return '';
  const avg = getAverageScore(company.scores);
  if (avg === 0) return '';
  const cls = avg >= 8 ? 'high' : avg >= 6 ? 'mid' : 'low';
  return `<span class="score-badge ${cls}">★ ${avg.toFixed(1)}</span>`;
}

function renderScoreBadge(scores) {
  if (!scores) return '';
  const avg = getAverageScore(scores);
  if (avg === 0) return '';
  const cls = avg >= 8 ? 'high' : avg >= 6 ? 'mid' : 'low';
  return `<span class="score-badge ${cls}">★ ${avg.toFixed(1)}</span>`;
}

// ─── INVESTMENT THESIS ───
function renderThesis(thesis) {
  if (!thesis) return '';
  return `
    <div class="thesis-section">
      <h4>Investment Thesis</h4>
      ${thesis.bull ? `
        <div class="thesis-item thesis-bull">
          <div class="thesis-label">Bull Case</div>
          ${thesis.bull}
        </div>
      ` : ''}
      ${thesis.bear ? `
        <div class="thesis-item thesis-bear">
          <div class="thesis-label">Bear Case</div>
          ${thesis.bear}
        </div>
      ` : ''}
      ${thesis.risks && thesis.risks.length > 0 ? `
        <div class="thesis-risks">
          <h5>Key Risks</h5>
          ${thesis.risks.map(r => `<div class="thesis-risk-item">${r}</div>`).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

// ─── RADAR CHART ───
function renderRadarChart(scores) {
  if (!scores) return '';
  const labels = ['Team', 'Traction', 'Tech Moat', 'Market', 'Momentum'];
  const keys = ['team', 'traction', 'techMoat', 'market', 'momentum'];
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 100;
  const levels = [0.25, 0.5, 0.75, 1.0];

  function polarToCart(angle, radius) {
    const a = (angle - 90) * Math.PI / 180;
    return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
  }

  const angleStep = 360 / 5;

  // Grid polygons
  let gridSvg = '';
  levels.forEach(level => {
    const points = [];
    for (let i = 0; i < 5; i++) {
      const [x, y] = polarToCart(i * angleStep, maxR * level);
      points.push(`${x},${y}`);
    }
    gridSvg += `<polygon points="${points.join(' ')}" class="radar-grid"/>`;
  });

  // Axis lines
  let axisSvg = '';
  for (let i = 0; i < 5; i++) {
    const [x, y] = polarToCart(i * angleStep, maxR);
    axisSvg += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="radar-axis"/>`;
  }

  // Data polygon
  const dataPoints = [];
  for (let i = 0; i < 5; i++) {
    const val = (scores[keys[i]] || 0) / 10;
    const [x, y] = polarToCart(i * angleStep, maxR * val);
    dataPoints.push(`${x},${y}`);
  }

  // Labels
  let labelsSvg = '';
  for (let i = 0; i < 5; i++) {
    const [x, y] = polarToCart(i * angleStep, maxR + 22);
    const val = scores[keys[i]] || 0;
    labelsSvg += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" class="radar-label">${labels[i]}</text>`;
    const [sx, sy] = polarToCart(i * angleStep, maxR * (val / 10) + 12);
    labelsSvg += `<text x="${sx}" y="${sy}" text-anchor="middle" dominant-baseline="middle" class="radar-score">${val}</text>`;
  }

  return `
    <div class="radar-chart-container">
      <div>
        <h4>Intelligence Scores</h4>
        <div class="radar-chart">
          <svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
            ${gridSvg}
            ${axisSvg}
            <polygon points="${dataPoints.join(' ')}" class="radar-data"/>
            ${labelsSvg}
          </svg>
        </div>
      </div>
    </div>
  `;
}

// ─── BOOKMARKS ───
// Renamed companies: bookmarks and Pro watchlist columns are saved in the browser by
// company name, so rewrite any former name (COMPANIES[].formerNames) to the current
// name before they load. Runs on every page load; does nothing once lists are current.
(function migrateRenamedCompanies() {
  if (typeof COMPANIES === 'undefined') return;
  const current = {};
  COMPANIES.forEach(c => (c.formerNames || []).forEach(f => { current[f] = c.name; }));
  if (!Object.keys(current).length) return;
  const fix = n => current[n] || n;
  try {
    const saved = JSON.parse(localStorage.getItem('til-bookmarks') || '[]');
    if (Array.isArray(saved) && saved.some(n => current[n])) {
      localStorage.setItem('til-bookmarks', JSON.stringify([...new Set(saved.map(fix))]));
    }
    const board = JSON.parse(localStorage.getItem('til-pro-watchlist') || '{}');
    let changed = false;
    Object.keys(board || {}).forEach(col => {
      if (Array.isArray(board[col]) && board[col].some(n => current[n])) {
        board[col] = [...new Set(board[col].map(fix))];
        changed = true;
      }
    });
    if (changed) localStorage.setItem('til-pro-watchlist', JSON.stringify(board));
  } catch (e) { console.warn('[TIL] Rename migration skipped:', e); }
})();

let bookmarks = [];
try { bookmarks = JSON.parse(localStorage.getItem('til-bookmarks') || '[]'); } catch(e) { console.warn('[TIL] Failed to load bookmarks:', e); }

function isBookmarked(name) {
  return bookmarks.includes(name);
}

function toggleBookmark(name) {
  if (isBookmarked(name)) {
    bookmarks = bookmarks.filter(b => b !== name);
  } else {
    bookmarks.push(name);
  }
  try { localStorage.setItem('til-bookmarks', JSON.stringify(bookmarks)); } catch(e) { console.warn('[TIL] Storage full'); }
}

// ─── COMPARE ───
let compareList = [];
const MAX_COMPARE = 3;

function toggleCompare(name) {
  const idx = compareList.indexOf(name);
  if (idx > -1) {
    compareList.splice(idx, 1);
  } else if (compareList.length < MAX_COMPARE) {
    compareList.push(name);
  }
  updateCompareBar();
  // Re-render to update card states
  applyFilters();
}

function updateCompareBar() {
  const bar = document.getElementById('compare-bar');
  const items = document.getElementById('compare-items');

  if (compareList.length === 0) {
    bar.classList.remove('visible');
    return;
  }

  bar.classList.add('visible');
  items.innerHTML = compareList.map(name => {
    const c = COMPANIES.find(co => co.name === name);
    if (!c) return '';
    const sectorInfo = SECTORS[c.sector] || { color: '#6b7280', icon: '' };
    return `<div class="compare-item">
      <span style="color:${sectorInfo.color}">${sectorInfo.icon}</span> ${name}
      <button onclick="toggleCompare('${name.replace(/'/g, "\\'")}')" class="compare-remove">&times;</button>
    </div>`;
  }).join('');
}

function showComparison() {
  // Redirect to enhanced comparison modal
  openCompareView();
}

// ─── MODAL ───
function openModal() {
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.remove('active');
  document.body.style.overflow = '';
}

// ─── PODCAST SECTION ───
function initPodcastSection() {
  var container = document.getElementById('podcast-latest');
  if (!container || typeof FIELD_NOTES === 'undefined') return;

  // Round 7m: merge curated FIELD_NOTES with Substack RSS auto-feed
  var notesAll = (typeof mergeAuto === 'function')
    ? mergeAuto(FIELD_NOTES, getAutoGlobal('FIELD_NOTES_AUTO'), function(n) { return n && (n.title || n.id); })
    : FIELD_NOTES;

  var podcasts = notesAll.filter(function(n) { return n.type === 'podcast' || n.type === 'interview'; })
    .sort(function(a, b) { return new Date(b.date) - new Date(a.date); });

  if (!podcasts.length) { container.parentElement.style.display = 'none'; return; }

  function podcastHTML(ep) {
    return '<a class="podcast-card" href="' + sanitizeUrl(ep.sourceUrl || '#') + '" target="_blank" rel="noopener">' +
      '<div class="podcast-type">' + (ep.type === 'podcast' ? '🎙️ Podcast' : '🎤 Interview') + '</div>' +
      '<h4 class="podcast-title">' + escapeHtml(ep.title) + '</h4>' +
      '<div class="podcast-guest">' + escapeHtml(ep.founder || '') + (ep.founderTitle ? ', ' + escapeHtml(ep.founderTitle) : '') + '</div>' +
      '<div class="podcast-company">' + escapeHtml(ep.company) + '</div>' +
      '<div class="podcast-date">' + escapeHtml(ep.date) + '</div>' +
    '</a>';
  }

  if (typeof paginateList === 'function') {
    paginateList(container, podcasts, podcastHTML, { initialCount: 6, stepSize: 6, label: 'episodes', wrapperTag: 'div', wrapperClass: 'podcast-grid' });
  } else {
    var html = '<div class="podcast-grid">' + podcasts.slice(0, 6).map(podcastHTML).join('') + '</div>';
    container.innerHTML = html;
  }
}

// ─── PARTNER PORTAL ───
function openPartnerPortal(formType, eventName) {
  const overlay = document.getElementById('partner-portal-overlay');
  const body = document.getElementById('partner-portal-body');

  if (formType === 'nominate') {
    body.innerHTML = `
      <div class="partner-portal-header">
        <h2>🏆 Nominate a Company</h2>
        <p>Know a frontier tech company that deserves recognition? Tell us about them.</p>
      </div>
      <form class="partner-form" onsubmit="submitPartnerForm(event, 'nomination')">
        <div class="form-group">
          <label>Company Name *</label>
          <input type="text" name="company" required placeholder="e.g., Anduril Industries">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Sector *</label>
            <select name="sector" required>
              <option value="">Select sector...</option>
              <option value="Defense & Security">Defense & Security</option>
              <option value="Space & Aerospace">Space & Aerospace</option>
              <option value="AI & Software">AI & Software</option>
              <option value="Climate & Energy">Climate & Energy</option>
              <option value="Biotech & Health">Biotech & Health</option>
              <option value="Robotics & Manufacturing">Robotics & Manufacturing</option>
              <option value="Transportation">Transportation</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div class="form-group">
            <label>Stage</label>
            <select name="stage">
              <option value="">Select stage...</option>
              <option value="Seed">Seed</option>
              <option value="Series A">Series A</option>
              <option value="Series B">Series B</option>
              <option value="Series C+">Series C+</option>
              <option value="Public">Public</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Website</label>
          <input type="url" name="website" placeholder="https://...">
        </div>
        <div class="form-group">
          <label>Why should they be included? *</label>
          <textarea name="reason" required placeholder="What makes this company innovative? What are they building?"></textarea>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Your Name</label>
            <input type="text" name="submitter_name" placeholder="Optional">
          </div>
          <div class="form-group">
            <label>Your Email</label>
            <input type="email" name="submitter_email" placeholder="Optional">
          </div>
        </div>
        <button type="submit" class="form-submit-btn">Submit Nomination</button>
      </form>
    `;
  } else if (formType === 'correction') {
    body.innerHTML = `
      <div class="partner-portal-header">
        <h2>✏️ Submit a Correction</h2>
        <p>Found outdated or incorrect data? Help us keep the database accurate.</p>
      </div>
      <form class="partner-form" onsubmit="submitPartnerForm(event, 'correction')">
        <div class="form-group">
          <label>Company Name *</label>
          <input type="text" name="company" required placeholder="Which company needs correction?">
        </div>
        <div class="form-group">
          <label>What needs to be corrected? *</label>
          <select name="field" required>
            <option value="">Select field...</option>
            <option value="valuation">Valuation</option>
            <option value="funding">Funding Amount</option>
            <option value="headcount">Headcount</option>
            <option value="location">Location/HQ</option>
            <option value="description">Description</option>
            <option value="founders">Founders</option>
            <option value="investors">Investors</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div class="form-group">
          <label>Correct Information *</label>
          <textarea name="correction" required placeholder="What is the correct information? Please include a source if available."></textarea>
        </div>
        <div class="form-group">
          <label>Source URL</label>
          <input type="url" name="source" placeholder="Link to source (Crunchbase, news article, etc.)">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Your Name</label>
            <input type="text" name="submitter_name" placeholder="Optional">
          </div>
          <div class="form-group">
            <label>Your Email</label>
            <input type="email" name="submitter_email" placeholder="For follow-up questions">
          </div>
        </div>
        <button type="submit" class="form-submit-btn">Submit Correction</button>
      </form>
    `;
  } else if (formType === 'founder-apply') {
    var sectorOptions = '';
    if (typeof SECTORS !== 'undefined') {
      Object.keys(SECTORS).forEach(function(s) {
        sectorOptions += '<option value="' + s + '">' + s + '</option>';
      });
    } else {
      sectorOptions = '<option value="Defense & Security">Defense & Security</option><option value="Space & Aerospace">Space & Aerospace</option><option value="AI & Software">AI & Software</option><option value="Climate & Energy">Climate & Energy</option><option value="Biotech & Health">Biotech & Health</option><option value="Robotics & Manufacturing">Robotics & Manufacturing</option><option value="Nuclear Energy">Nuclear Energy</option><option value="Transportation">Transportation</option><option value="Other">Other</option>';
    }
    body.innerHTML = `
      <div class="partner-portal-header">
        <h2>🚀 Apply to Be Listed</h2>
        <p>Get your company in front of investors, analysts, and defense primes on the ROS Innovators League.</p>
      </div>
      <form class="partner-form" onsubmit="submitPartnerForm(event, 'founder-apply')">
        <div class="form-row">
          <div class="form-group">
            <label>Company Name *</label>
            <input type="text" name="company" required placeholder="Your company name">
          </div>
          <div class="form-group">
            <label>Founder Name *</label>
            <input type="text" name="founder_name" required placeholder="Full name">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Email *</label>
            <input type="email" name="email" required placeholder="you@company.com">
          </div>
          <div class="form-group">
            <label>Website *</label>
            <input type="url" name="website" required placeholder="https://...">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Sector *</label>
            <select name="sector" required>
              <option value="">Select sector...</option>
              ${sectorOptions}
            </select>
          </div>
          <div class="form-group">
            <label>Funding Stage</label>
            <select name="stage">
              <option value="">Select stage...</option>
              <option value="Pre-Seed">Pre-Seed</option>
              <option value="Seed">Seed</option>
              <option value="Series A">Series A</option>
              <option value="Series B">Series B</option>
              <option value="Series C+">Series C+</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>One-Line Pitch *</label>
          <textarea name="pitch" required maxlength="200" placeholder="What does your company do in one sentence? (max 200 characters)"></textarea>
        </div>
        <div class="form-group">
          <label>What makes you frontier tech?</label>
          <textarea name="frontier_reason" placeholder="Why is your company building something genuinely new? What makes you different from incumbents?"></textarea>
        </div>
        <button type="submit" class="form-submit-btn">Submit Application</button>
      </form>
    `;
  } else if (formType === 'event-rsvp') {
    body.innerHTML = `
      <div class="partner-portal-header">
        <h2>\u{1F4E8} Request an Invite</h2>
        <p>Seats are limited. Tell us a bit about yourself and we'll follow up.</p>
      </div>
      <form class="partner-form" onsubmit="submitPartnerForm(event, 'event-rsvp')">
        <div class="form-group">
          <label>Event</label>
          <input type="text" name="event_name" value="${eventName || ''}" readonly style="background:var(--bg-secondary);color:var(--text-secondary);">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Your Name *</label>
            <input type="text" name="submitter_name" required placeholder="Full name">
          </div>
          <div class="form-group">
            <label>Your Email *</label>
            <input type="email" name="submitter_email" required placeholder="Email address">
          </div>
        </div>
        <div class="form-group">
          <label>Your Role *</label>
          <select name="role" required>
            <option value="">Select role...</option>
            <option value="founder">Founder / CEO</option>
            <option value="investor">Investor (VC / Angel / Family Office)</option>
            <option value="analyst">Analyst / Researcher</option>
            <option value="government">Government / Defense</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div class="form-group">
          <label>Company / Firm</label>
          <input type="text" name="company" placeholder="Your company or firm">
        </div>
        <div class="form-group">
          <label>Anything else we should know?</label>
          <textarea name="notes" placeholder="Optional — why you'd like to attend, who you'd like to meet, etc."></textarea>
        </div>
        <button type="submit" class="form-submit-btn">Request Invite</button>
      </form>
    `;
  }

  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closePartnerPortal() {
  const overlay = document.getElementById('partner-portal-overlay');
  overlay.classList.remove('active');
  document.body.style.overflow = '';
}

function submitPartnerForm(event, type) {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  data.type = type;
  data.timestamp = new Date().toISOString();

  // Store submissions locally (in real app, would send to backend)
  let submissions = [];
  try { submissions = JSON.parse(localStorage.getItem('til-submissions') || '[]'); } catch(e) { console.warn('[TIL] Failed to load submissions:', e); }
  submissions.push(data);
  try { localStorage.setItem('til-submissions', JSON.stringify(submissions)); } catch(e) { console.warn('[TIL] Storage full'); }

  // For founder-apply, also construct a mailto link
  if (type === 'founder-apply') {
    var subject = 'Innovators League Application: ' + (data.company || 'New Company');
    var mailBody = 'Company: ' + (data.company || '') + '\n' +
      'Founder: ' + (data.founder_name || '') + '\n' +
      'Email: ' + (data.email || '') + '\n' +
      'Website: ' + (data.website || '') + '\n' +
      'Sector: ' + (data.sector || '') + '\n' +
      'Stage: ' + (data.stage || '') + '\n' +
      'Pitch: ' + (data.pitch || '') + '\n' +
      'Frontier Reason: ' + (data.frontier_reason || '') + '\n' +
      'Submitted: ' + data.timestamp;
    var mailtoUrl = 'mailto:founders@rationaloptimistsociety.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(mailBody);
    window.open(mailtoUrl, '_blank');
  }

  // Show success message
  var successMsg = '';
  if (type === 'founder-apply') {
    successMsg = 'Application received. We review every submission and will be in touch if your company is a fit for the ROS Innovators League.';
  } else if (type === 'nomination') {
    successMsg = 'Your nomination has been submitted. Our team will review it shortly.';
  } else if (type === 'event-rsvp') {
    successMsg = 'Your invite request has been submitted. We\'ll follow up shortly.';
  } else {
    successMsg = 'Your correction has been submitted. We appreciate your help keeping our data accurate.';
  }

  const body = document.getElementById('partner-portal-body');
  body.innerHTML = `
    <div class="form-success">
      <div class="form-success-icon">✅</div>
      <h3>Thank you!</h3>
      <p>${successMsg}</p>
      <button class="form-submit-btn" onclick="closePartnerPortal()" style="margin-top: 24px;">Close</button>
    </div>
  `;
}

// Initialize Partner Portal close handlers
document.addEventListener('DOMContentLoaded', () => {
  const portalOverlay = document.getElementById('partner-portal-overlay');
  const portalClose = document.getElementById('partner-portal-close');

  if (portalClose) {
    portalClose.addEventListener('click', closePartnerPortal);
  }

  if (portalOverlay) {
    portalOverlay.addEventListener('click', (e) => {
      if (e.target === portalOverlay) closePartnerPortal();
    });
  }
});

// Navigate to full company profile page
function openCompanyProfile(companyName) {
  window.location.href = `company.html?slug=${companyToSlug(companyName)}`;
}

// Get company profile URL (for links)
function getCompanyProfileUrl(companyName) {
  return `company.html?slug=${companyToSlug(companyName)}`;
}

function openCompanyModal(companyName) {
  // Auth gating disabled — all companies open while site is pre-launch
  // Resolve dataset aliases ("Anduril" → "Anduril Industries") before lookup.
  const resolvedName = resolveCompanyName(companyName);
  const company = COMPANIES.find(c => c.name === (resolvedName || companyName));
  if (!company) {
    // Never a silent no-op: tell the user why nothing opened.
    if (typeof showNotification === 'function') {
      showNotification(`${companyName} isn't in the tracked company universe`);
    }
    return;
  }

  const sectorInfo = SECTORS[company.sector] || { color: '#6b7280', icon: '' };
  const saved = isBookmarked(company.name);
  const country = getCountry(company.state, company.location);

  // ─── SIMILAR COMPANIES ENGINE ───
  // Computes similarity scores using tags, sector, thesisCluster, fundingStage, techApproach, and scores
  const related = (() => {
    const candidates = COMPANIES.filter(c => c.name !== company.name);
    const scored = candidates.map(c => {
      let sim = 0;

      // 1. Sector match (weight: 25)
      if (c.sector === company.sector) sim += 25;

      // 2. Tag overlap (weight: up to 30)
      const tagsA = new Set((company.tags || []).map(t => t.toLowerCase()));
      const tagsB = new Set((c.tags || []).map(t => t.toLowerCase()));
      const intersection = [...tagsA].filter(t => tagsB.has(t)).length;
      const union = new Set([...tagsA, ...tagsB]).size;
      if (union > 0) sim += (intersection / union) * 30;

      // 3. Thesis cluster match (weight: 15)
      if (company.thesisCluster && c.thesisCluster && company.thesisCluster === c.thesisCluster) sim += 15;

      // 4. Funding stage similarity (weight: 10)
      const stages = ['Pre-Seed', 'Seed', 'Series A', 'Series B', 'Series C', 'Series D', 'Growth', 'Late Stage', 'Public'];
      const stageA = stages.indexOf(company.fundingStage);
      const stageB = stages.indexOf(c.fundingStage);
      if (stageA >= 0 && stageB >= 0) {
        const dist = Math.abs(stageA - stageB);
        sim += Math.max(0, 10 - dist * 2.5);
      } else if (company.fundingStage === c.fundingStage) {
        sim += 10;
      }

      // 5. Tech approach similarity (weight: 10)
      if (company.techApproach && c.techApproach) {
        const wordsA = new Set(company.techApproach.toLowerCase().split(/[\s,;/]+/));
        const wordsB = new Set(c.techApproach.toLowerCase().split(/[\s,;/]+/));
        const techIntersect = [...wordsA].filter(w => w.length > 3 && wordsB.has(w)).length;
        if (techIntersect > 0) sim += Math.min(10, techIntersect * 3);
      }

      // 6. Score profile similarity — cosine on 6-dim scores (weight: 10)
      if (company.scores && c.scores) {
        const dims = ['technology', 'market', 'team', 'capital', 'momentum', 'risk'];
        const vecA = dims.map(d => (company.scores[d] || 0));
        const vecB = dims.map(d => (c.scores[d] || 0));
        const dot = vecA.reduce((s, v, i) => s + v * vecB[i], 0);
        const magA = Math.sqrt(vecA.reduce((s, v) => s + v * v, 0));
        const magB = Math.sqrt(vecB.reduce((s, v) => s + v * v, 0));
        if (magA > 0 && magB > 0) sim += (dot / (magA * magB)) * 10;
      }

      return { company: c, similarity: sim };
    });

    return scored
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 6)
      .filter(s => s.similarity > 5);
  })();

  // Competitors from data
  const competitors = (company.competitors || [])
    .map(name => COMPANIES.find(c => c.name === name))
    .filter(Boolean);

  const body = document.getElementById('modal-body');

  // Get last funding round from FUNDING_TRACKER if available
  const lastRound = typeof FUNDING_TRACKER !== 'undefined'
    ? FUNDING_TRACKER.find(f => f.company === company.name)
    : null;

  // Get key investors from DEAL_TRACKER if available
  const investors = typeof DEAL_TRACKER !== 'undefined'
    ? [...new Set(DEAL_TRACKER.filter(d => d.company === company.name).map(d => d.investor))].slice(0, 5)
    : [];

  body.innerHTML = `
    <div class="modal-sector-badge" style="background:${sectorInfo.color}15; color:${sectorInfo.color}; border: 1px solid ${sectorInfo.color}30;">
      ${sectorInfo.icon} ${company.sector}
    </div>
    <h2 class="modal-company-name">${company.name} ${renderSignalBadge(company.signal)} ${renderStatusChip(company)}</h2>
    ${company.founder ? `<p class="modal-founder">Founded by ${company.founder}</p>` : ''}
    ${renderFounderConnectionBadge(company.name)}

    <div class="modal-meta-row">
      <p class="modal-location">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
        ${company.location} &middot; ${country}
      </p>
      ${company.founded ? `<span class="modal-founded">Est. ${company.founded}</span>` : ''}
      ${company.employees ? `<span class="modal-employees">👥 ${company.employees} employees</span>` : ''}
    </div>

    <div class="modal-stats">
      ${company.fundingStage ? `<div class="modal-stat"><span class="modal-stat-label">Stage</span><span class="modal-stat-value">${company.fundingStage}</span></div>` : ''}
      ${company.totalRaised ? `<div class="modal-stat"><span class="modal-stat-label">Total Raised</span><span class="modal-stat-value">${company.totalRaised}</span></div>` : ''}
      ${company.valuation ? `<div class="modal-stat"><span class="modal-stat-label">Valuation</span><span class="modal-stat-value${String(company.valuation).toLowerCase() === 'undisclosed' ? ' valuation-undisclosed' : ''}">${company.valuation}</span>${company.valuationType === 'disclosed' ? `<span class="trust-chip" title="${escapeAttr(company.valuationAsOf || 'Disclosed valuation')}">✓ disclosed</span>` : ''}</div>` : ''}
      ${lastRound ? `<div class="modal-stat"><span class="modal-stat-label">Last Round</span><span class="modal-stat-value">${lastRound.amount} (${lastRound.date})</span></div>` : ''}
    </div>

    ${investors.length > 0 ? `
      <div class="modal-investors">
        <span class="modal-investors-label">Key Investors:</span>
        <span class="modal-investors-list">${investors.join(', ')}</span>
      </div>
    ` : ''}

    ${company.insight ? `
      <div class="modal-insight">
        <div class="modal-insight-label">ROS Intelligence</div>
        ${company.insight}
      </div>
    ` : ''}

    ${renderFounderQuote(company.name)}

    ${renderRadarChart(company.scores)}

    ${renderThesis(company.thesis)}

    <p class="modal-description">${company.description}</p>

    <div class="modal-tags">
      ${company.tags.map(t => `<span class="tag">${t}</span>`).join('')}
    </div>

    ${(() => {
      const backers = (typeof VC_FIRMS !== 'undefined' ? VC_FIRMS : [])
        .filter(f => f.portfolioCompanies.includes(company.name))
        .map(f => f.shortName);
      return backers.length > 0 ? `
        <div class="modal-competitors" style="margin-top:16px;">
          <h4>VC Backers</h4>
          <div class="competitors-grid">
            ${backers.map(b => `<a href="investors.html" class="competitor-chip">${b}</a>`).join('')}
          </div>
        </div>
      ` : '';
    })()}

    ${!company.scores && !company.insight ? '<p class="assessment-pending">⏳ Full intelligence assessment pending</p>' : ''}

    ${(() => {
      const mafias = getCompanyMafias(company.name);
      return mafias.length > 0 ? `
        <div class="modal-mafias">
          <h4>Founder Network</h4>
          <div class="mafia-badges">
            ${mafias.map(m => `
              <div class="mafia-badge" style="background:${m.color}12; border:1px solid ${m.color}30; color:${m.color};">
                <span class="mafia-icon">${m.icon}</span>
                <span class="mafia-name">${m.mafia}</span>
                <span class="mafia-detail">${m.detail}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : '';
    })()}

    ${(() => {
      const rev = typeof REVENUE_INTEL !== 'undefined' ? REVENUE_INTEL.find(r => r.company === company.name) : null;
      return rev ? `
        <div class="modal-revenue">
          <h4>Revenue Intelligence</h4>
          <div class="revenue-grid">
            <div class="revenue-item"><span class="revenue-label">Revenue</span><span class="revenue-value">${rev.revenue}</span></div>
            <div class="revenue-item"><span class="revenue-label">Period</span><span class="revenue-value">${rev.period}</span></div>
            <div class="revenue-item"><span class="revenue-label">Growth</span><span class="revenue-value" style="color:var(--accent);">${rev.growth}</span></div>
            <div class="revenue-item"><span class="revenue-label">Source</span><span class="revenue-value" style="font-size:11px;">${rev.source}</span></div>
          </div>
        </div>
      ` : '';
    })()}

    ${(() => {
      const benchmarks = typeof VALUATION_BENCHMARKS !== 'undefined' ? VALUATION_BENCHMARKS[company.sector] : null;
      if (!benchmarks || !company.fundingStage) return '';
      const stage = company.fundingStage.toLowerCase();
      let stageData = null;
      if (stage.includes('seed') || stage.includes('pre-seed')) stageData = benchmarks.seed;
      else if (stage.includes('series a') || stage === 'early stage') stageData = benchmarks.seriesA;
      else if (stage.includes('series b')) stageData = benchmarks.seriesB;
      else if (stage.includes('series c') || stage.includes('series d')) stageData = benchmarks.seriesC;
      else if (stage.includes('growth') || stage.includes('late') || stage.includes('series e') || stage.includes('series f') || stage.includes('series g')) stageData = benchmarks.growth;
      if (!stageData) return '';
      return `
        <div class="modal-valuation-context">
          <div class="val-context-label">📊 Sector Valuation Context: ${company.sector}</div>
          <div class="val-context-text">Median ${company.fundingStage} valuation: <strong>${stageData.median}</strong> (range: ${stageData.range}, ${stageData.deals} deals tracked)</div>
          ${benchmarks.note ? `<div class="val-context-note">${benchmarks.note}</div>` : ''}
        </div>
      `;
    })()}

    ${(() => {
      const iscore = getInnovatorScore(company.name);
      if (!iscore) return '';
      const tierColors = { elite: '#22c55e', strong: '#60a5fa', promising: '#f59e0b', early: '#6b7280' };
      const tc = tierColors[iscore.tier];
      const dims = [
        { label: 'Technology Moat', value: iscore.techMoat, color: '#60a5fa', weight: '25%' },
        { label: 'Momentum', value: iscore.momentum, color: '#f59e0b', weight: '25%' },
        { label: 'Team Pedigree', value: iscore.teamPedigree, color: '#8b5cf6', weight: '15%' },
        { label: 'Market Gravity', value: iscore.marketGravity, color: '#22c55e', weight: '15%' },
        { label: 'Capital Efficiency', value: iscore.capitalEfficiency, color: '#06b6d4', weight: '10%' },
        { label: "Gov't Traction", value: iscore.govTraction, color: '#dc2626', weight: '10%' }
      ];
      return `
        <div class="modal-iscore">
          <div class="modal-iscore-header">
            <h4>Innovator Score™</h4>
            <div class="modal-iscore-total" style="border-color:${tc};">
              <span style="color:${tc}; font-size:28px; font-weight:800;">${iscore.composite.toFixed(0)}</span>
              <span class="modal-iscore-tier" style="background:${tc}15; color:${tc}; border:1px solid ${tc}40;">${iscore.tier.toUpperCase()}</span>
            </div>
          </div>
          <div class="modal-iscore-dims">
            ${dims.map(d => `
              <div class="modal-iscore-dim">
                <div class="modal-iscore-dim-label"><span style="color:${d.color};">●</span> ${d.label} <small style="color:var(--text-muted);">${d.weight}</small></div>
                <div class="modal-iscore-dim-bar"><div style="width:${d.value * 10}%; background:${d.color}; height:100%; border-radius:3px;"></div></div>
                <span class="modal-iscore-dim-val">${d.value}/10</span>
              </div>
            `).join('')}
          </div>
          ${iscore.note ? `<p class="modal-iscore-note">${iscore.note}</p>` : ''}
        </div>
      `;
    })()}

    ${(() => {
      const patent = typeof PATENT_INTEL !== 'undefined' ? PATENT_INTEL.find(p => p.company === company.name || resolveCompanyName(p.company) === company.name) : null;
      // Auto-detected rows pending manual review carry a placeholder 5/10
      // ipMoatScore and raw CPC codes — never present those as real intel.
      if (!patent || (patent.note || '').includes('Pending manual review')) return '';
      const moatColor = patent.ipMoatScore >= 8 ? '#22c55e' : patent.ipMoatScore >= 6 ? '#f59e0b' : '#6b7280';
      return `
        <div class="modal-patent">
          <h4>Patent Intelligence</h4>
          <div class="modal-patent-stats">
            <div><span class="modal-patent-val">${patent.totalPatents}</span><span class="modal-patent-lbl">Patents</span></div>
            <div><span class="modal-patent-val">${patent.velocity}</span><span class="modal-patent-lbl">Filing Rate</span></div>
            <div><span class="modal-patent-val" style="color:${moatColor};">${patent.ipMoatScore}/10</span><span class="modal-patent-lbl">IP Moat</span></div>
          </div>
          <div class="modal-patent-areas">${(patent.techAreas || []).map(t => `<span class="patent-tech-tag">${t}</span>`).join('')}</div>
        </div>
      `;
    })()}

    ${(() => {
      // Government Intelligence — aggregate all gov data sources
      const govItems = [];
      const nameLower = company.name.toLowerCase();

      // GOV_CONTRACTS_AUTO (USAspending federal contracts)
      const govContract = typeof GOV_CONTRACTS_AUTO !== 'undefined'
        ? GOV_CONTRACTS_AUTO.find(g => g.company && nameLower.includes(g.company.toLowerCase()))
        : null;
      if (govContract) {
        govItems.push({
          type: 'contract',
          icon: '🏛️',
          label: 'Federal Contracts',
          value: govContract.totalGovValue,
          detail: `${govContract.contractCount} contracts via ${(govContract.agencies || []).slice(0, 2).join(', ')}`,
        });
      }

      // ARPA_E_PROJECTS_AUTO
      const arpaE = typeof ARPA_E_PROJECTS_AUTO !== 'undefined'
        ? ARPA_E_PROJECTS_AUTO.filter(p => {
            const org = (p.organization || '').toLowerCase();
            return org.includes(nameLower) || nameLower.includes(org.split(',')[0].split(' inc')[0].split(' llc')[0].trim());
          })
        : [];
      if (arpaE.length > 0) {
        const totalFunding = arpaE.reduce((s, p) => s + (p.awardAmount || 0), 0);
        const formatted = totalFunding >= 1000000 ? `$${(totalFunding/1000000).toFixed(1)}M` : `$${(totalFunding/1000).toFixed(0)}K`;
        const programs = [...new Set(arpaE.map(p => p.programAcronym).filter(Boolean))].slice(0, 3);
        govItems.push({
          type: 'arpa-e',
          icon: '⚡',
          label: 'ARPA-E Funding',
          value: formatted,
          detail: `${arpaE.length} project${arpaE.length > 1 ? 's' : ''}${programs.length ? ' — ' + programs.join(', ') : ''}`,
          status: arpaE.some(p => p.status === 'Active') ? 'Active' : 'Alumni',
        });
      }

      // NIH_GRANTS_AUTO
      const nihGrants = typeof NIH_GRANTS_AUTO !== 'undefined'
        ? NIH_GRANTS_AUTO.filter(g => {
            const org = (g.organization || '').toLowerCase();
            return org.includes(nameLower) || nameLower.includes(org.split(',')[0].trim());
          })
        : [];
      if (nihGrants.length > 0) {
        const totalNih = nihGrants.reduce((s, g) => s + (g.awardAmount || 0), 0);
        const formatted = totalNih >= 1000000 ? `$${(totalNih/1000000).toFixed(1)}M` : `$${(totalNih/1000).toFixed(0)}K`;
        const sbirCount = nihGrants.filter(g => g.isSbir).length;
        govItems.push({
          type: 'nih',
          icon: '🧬',
          label: 'NIH Grants',
          value: formatted,
          detail: `${nihGrants.length} grant${nihGrants.length > 1 ? 's' : ''}${sbirCount ? ` (${sbirCount} SBIR)` : ''}`,
        });
      }

      // SBIR_AWARDS_AUTO
      const sbirAwards = typeof SBIR_AWARDS_AUTO !== 'undefined'
        ? SBIR_AWARDS_AUTO.filter(a => {
            const firm = (a.firm || '').toLowerCase();
            return firm.includes(nameLower) || nameLower.includes(firm.split(',')[0].split(' inc')[0].split(' llc')[0].trim());
          })
        : [];
      if (sbirAwards.length > 0) {
        const totalSbir = sbirAwards.reduce((s, a) => s + (a.awardAmount || 0), 0);
        const formatted = totalSbir >= 1000000 ? `$${(totalSbir/1000000).toFixed(1)}M` : `$${(totalSbir/1000).toFixed(0)}K`;
        const agencies = [...new Set(sbirAwards.map(a => a.agency).filter(Boolean))].slice(0, 3);
        govItems.push({
          type: 'sbir',
          icon: '🔬',
          label: 'SBIR/STTR Awards',
          value: formatted,
          detail: `${sbirAwards.length} award${sbirAwards.length > 1 ? 's' : ''} — ${agencies.join(', ')}`,
        });
      }

      if (govItems.length === 0) return '';

      const totalGovValue = govItems.reduce((sum, item) => {
        const numStr = item.value.replace(/[^0-9.]/g, '');
        const num = parseFloat(numStr) || 0;
        const mult = item.value.includes('B') ? 1000000000 : item.value.includes('M') ? 1000000 : item.value.includes('K') ? 1000 : 1;
        return sum + (num * mult);
      }, 0);
      const totalFormatted = totalGovValue >= 1e9 ? `$${(totalGovValue/1e9).toFixed(1)}B+`
        : totalGovValue >= 1e6 ? `$${(totalGovValue/1e6).toFixed(1)}M`
        : `$${(totalGovValue/1e3).toFixed(0)}K`;

      return `
        <div class="modal-govintel" style="border:1px solid rgba(34,197,94,0.25);border-radius:12px;padding:16px 20px;margin:12px 0;background:rgba(34,197,94,0.04);">
          <h4 style="margin:0 0 12px 0;display:flex;align-items:center;gap:8px;font-size:14px;">
            <span style="font-size:16px;">🏛️</span> Government Intelligence
            <span style="margin-left:auto;font-size:13px;font-weight:700;color:#22c55e;">${totalFormatted} total</span>
          </h4>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
            ${govItems.map(item => `
              <div style="background:var(--bg-t, rgba(255,255,255,0.05));border-radius:8px;padding:10px 12px;">
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                  <span style="font-size:14px;">${item.icon}</span>
                  <span style="font-size:12px;font-weight:600;color:var(--text-s, #9ca3af);">${item.label}</span>
                  ${item.status ? `<span style="margin-left:auto;font-size:10px;padding:2px 6px;border-radius:4px;background:${item.status === 'Active' ? 'rgba(34,197,94,0.15)' : 'rgba(107,114,128,0.15)'};color:${item.status === 'Active' ? '#22c55e' : '#6b7280'};">${item.status}</span>` : ''}
                </div>
                <div style="font-size:18px;font-weight:700;color:var(--text, #fff);">${item.value}</div>
                <div style="font-size:11px;color:var(--text-s, #9ca3af);margin-top:2px;">${item.detail}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    })()}

    ${(() => {
      const alt = typeof ALT_DATA_SIGNALS !== 'undefined' ? ALT_DATA_SIGNALS.find(a => a.company === company.name) : null;
      if (!alt) return '';
      const hc = { surging: '#22c55e', growing: '#60a5fa', stable: '#f59e0b', declining: '#ef4444' };
      return `
        <div class="modal-altdata">
          <h4>Alternative Signals</h4>
          <div class="modal-altdata-grid">
            <div><span class="modal-altdata-lbl">Hiring</span><span style="color:${hc[alt.hiringVelocity] || '#6b7280'};">${(alt.hiringVelocity || '').toUpperCase()} (${alt.headcountEstimate})</span></div>
            <div><span class="modal-altdata-lbl">Traffic</span><span>${(alt.webTraffic || '').toUpperCase()}</span></div>
            <div><span class="modal-altdata-lbl">Sentiment</span><span>${(alt.newsSentiment || '').toUpperCase()}</span></div>
            <div><span class="modal-altdata-lbl">Signal</span><span>${alt.signalStrength}/10</span></div>
          </div>
          ${alt.keySignal ? `<p class="modal-altdata-signal">${alt.keySignal}</p>` : ''}
        </div>
      `;
    })()}

    ${(() => {
      // ─── DEAL HISTORY TIMELINE ───
      // Combines HISTORICAL_TRACKING funding data + DEAL_TRACKER individual deals
      const hist = typeof HISTORICAL_TRACKING !== 'undefined' ? HISTORICAL_TRACKING[company.name] : null;
      const deals = typeof DEAL_TRACKER !== 'undefined'
        ? DEAL_TRACKER.filter(d => d.company === company.name).sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        : [];
      const fundingEntry = typeof FUNDING_TRACKER !== 'undefined'
        ? FUNDING_TRACKER.find(f => f.company === company.name)
        : null;

      // Build timeline events from all sources
      const timelineEvents = [];

      // Source 1: HISTORICAL_TRACKING valuations (most reliable for round-by-round)
      if (hist && hist.valuations) {
        const seen = new Set();
        hist.valuations.forEach(v => {
          const key = v.date + v.event;
          if (!seen.has(key)) {
            seen.add(key);
            timelineEvents.push({
              date: v.date,
              round: v.event,
              valuation: v.value >= 1 ? '$' + v.value.toFixed(1) + 'B' : '$' + (v.value * 1000).toFixed(0) + 'M',
              source: 'historical'
            });
          }
        });
      }

      // Source 2: HISTORICAL_TRACKING funding (cumulative) — extract individual round amounts
      if (hist && hist.funding) {
        hist.funding.forEach((f, i) => {
          const existing = timelineEvents.find(e => e.date === f.date);
          const roundAmount = i > 0 ? f.cumulative - hist.funding[i-1].cumulative : f.cumulative;
          const amtStr = roundAmount >= 1 ? '$' + roundAmount.toFixed(1) + 'B' : '$' + (roundAmount * 1000).toFixed(0) + 'M';
          if (existing) {
            existing.amount = amtStr;
            existing.cumulative = f.cumulative >= 1 ? '$' + f.cumulative.toFixed(1) + 'B' : '$' + (f.cumulative * 1000).toFixed(0) + 'M';
          } else {
            timelineEvents.push({
              date: f.date,
              round: f.round,
              amount: amtStr,
              cumulative: f.cumulative >= 1 ? '$' + f.cumulative.toFixed(1) + 'B' : '$' + (f.cumulative * 1000).toFixed(0) + 'M',
              source: 'funding'
            });
          }
        });
      }

      // Source 3: DEAL_TRACKER entries (if no historical data exists)
      if (timelineEvents.length === 0 && deals.length > 0) {
        deals.forEach(d => {
          timelineEvents.push({
            date: d.date,
            round: d.round,
            amount: d.amount,
            investors: d.investor,
            source: 'deal'
          });
        });
      }

      // Source 4: If still nothing, use FUNDING_TRACKER last round
      if (timelineEvents.length === 0 && fundingEntry) {
        timelineEvents.push({
          date: fundingEntry.lastRoundDate,
          round: fundingEntry.lastRound,
          amount: fundingEntry.lastRoundAmount,
          valuation: fundingEntry.valuation || '',
          investors: (fundingEntry.leadInvestors || []).filter(i => i !== 'Undisclosed').join(', '),
          source: 'tracker'
        });
      }

      // Sort chronologically
      timelineEvents.sort((a, b) => (a.date || '').localeCompare(b.date || ''));

      if (timelineEvents.length === 0) return '';

      // Add investor info from DEAL_TRACKER to historical events
      if (deals.length > 0) {
        timelineEvents.forEach(evt => {
          if (!evt.investors) {
            const matchingDeals = deals.filter(d => {
              const dDate = (d.date || '').slice(0, 7);
              const eDate = (evt.date || '').slice(0, 7);
              return dDate === eDate || d.round === evt.round;
            });
            if (matchingDeals.length > 0) {
              evt.investors = [...new Set(matchingDeals.map(d => d.investor).filter(i => i && i !== 'Undisclosed'))].join(', ');
            }
          }
        });
      }

      // Also add lead investors from FUNDING_TRACKER for the latest event
      if (fundingEntry && fundingEntry.leadInvestors && timelineEvents.length > 0) {
        const lastEvt = timelineEvents[timelineEvents.length - 1];
        if (!lastEvt.investors) {
          lastEvt.investors = fundingEntry.leadInvestors.filter(i => i !== 'Undisclosed').join(', ');
        }
      }

      return `
        <div class="modal-deal-timeline">
          <h4>
            <span>💰</span> Deal History Timeline
            <span class="deal-timeline-total">${fundingEntry ? fundingEntry.totalRaised : company.totalRaised || ''} raised</span>
          </h4>
          <div class="deal-timeline-track">
            ${timelineEvents.map((evt, i) => {
              const isLatest = i === timelineEvents.length - 1;
              const dateStr = evt.date ? new Date(evt.date + '-01').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '';
              return `
                <div class="deal-timeline-event${isLatest ? ' latest' : ''}">
                  <div class="deal-timeline-dot${isLatest ? ' latest' : ''}"></div>
                  <div class="deal-timeline-content">
                    <div class="deal-timeline-round">${evt.round || 'Funding'}${evt.amount ? ' — ' + evt.amount : ''}</div>
                    <div class="deal-timeline-meta">
                      <span class="deal-timeline-date">${dateStr}</span>
                      ${evt.valuation ? '<span class="deal-timeline-val">@ ' + evt.valuation + '</span>' : ''}
                    </div>
                    ${evt.investors ? '<div class="deal-timeline-investors">' + evt.investors + '</div>' : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    })()}

    ${(() => {
      // ─── HEADCOUNT GROWTH CHART ───
      // Uses HISTORICAL_TRACKING headcount time-series + HEADCOUNT_ESTIMATES current snapshot
      const hist = typeof HISTORICAL_TRACKING !== 'undefined' ? HISTORICAL_TRACKING[company.name] : null;
      const hcEst = typeof HEADCOUNT_ESTIMATES !== 'undefined'
        ? HEADCOUNT_ESTIMATES.find(h => h.company === company.name)
        : null;

      // Need either historical headcount data or current estimate
      if (!hist?.headcount?.length && !hcEst) return '';

      const dataPoints = [];

      // Use historical time-series if available
      if (hist && hist.headcount && hist.headcount.length >= 2) {
        hist.headcount.forEach(h => {
          dataPoints.push({ date: h.date, count: h.count });
        });
        // Add current HEADCOUNT_ESTIMATES as latest data point if newer
        if (hcEst && hcEst.estimatedHeadcount) {
          const lastHistDate = hist.headcount[hist.headcount.length - 1].date;
          if (hcEst.lastUpdated > lastHistDate) {
            dataPoints.push({ date: hcEst.lastUpdated.slice(0, 7), count: hcEst.estimatedHeadcount });
          }
        }
      } else if (hcEst) {
        // No historical data — show current snapshot with hiring velocity indicator only
        const velocityColors = { surging: '#22c55e', rapid: '#60a5fa', growing: '#f59e0b', moderate: '#6b7280', declining: '#ef4444' };
        const vc = velocityColors[hcEst.hiringVelocity] || '#6b7280';
        return `
          <div class="modal-headcount">
            <h4><span>👥</span> Workforce Intelligence</h4>
            <div class="headcount-snapshot">
              <div class="headcount-stat-main">
                <span class="headcount-number">${hcEst.headcountFormatted}</span>
                <span class="headcount-label">Estimated Employees</span>
              </div>
              <div class="headcount-stat">
                <span class="headcount-stat-val">${hcEst.openPositions}</span>
                <span class="headcount-stat-lbl">Open Roles</span>
              </div>
              <div class="headcount-stat">
                <span class="headcount-stat-val" style="color:${vc};">${(hcEst.hiringVelocity || 'unknown').toUpperCase()}</span>
                <span class="headcount-stat-lbl">Hiring Velocity</span>
              </div>
              <div class="headcount-stat">
                <span class="headcount-stat-val">${(hcEst.vacancyRate * 100).toFixed(1)}%</span>
                <span class="headcount-stat-lbl">Vacancy Rate</span>
              </div>
              ${hcEst.growthTrend ? `<div class="headcount-stat"><span class="headcount-stat-val" style="color:${hcEst.growthTrend.startsWith('+') ? '#22c55e' : '#ef4444'};">${hcEst.growthTrend}</span><span class="headcount-stat-lbl">Growth Trend</span></div>` : ''}
            </div>
          </div>
        `;
      }

      if (dataPoints.length < 2) return '';

      // Build SVG sparkline chart
      const svgW = 460, svgH = 100, padL = 5, padR = 5, padT = 10, padB = 20;
      const chartW = svgW - padL - padR;
      const chartH = svgH - padT - padB;
      const minCount = Math.min(...dataPoints.map(d => d.count)) * 0.8;
      const maxCount = Math.max(...dataPoints.map(d => d.count)) * 1.1;
      const range = maxCount - minCount || 1;

      const points = dataPoints.map((d, i) => {
        const x = padL + (i / (dataPoints.length - 1)) * chartW;
        const y = padT + chartH - ((d.count - minCount) / range) * chartH;
        return { x, y, ...d };
      });

      const linePath = points.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
      const areaPath = linePath + ' L' + points[points.length-1].x.toFixed(1) + ',' + (padT + chartH) + ' L' + points[0].x.toFixed(1) + ',' + (padT + chartH) + ' Z';

      const firstCount = dataPoints[0].count;
      const lastCount = dataPoints[dataPoints.length - 1].count;
      const growth = firstCount > 0 ? ((lastCount / firstCount - 1) * 100).toFixed(0) : 0;

      // Current headcount estimate info
      const currentHc = hcEst ? hcEst.estimatedHeadcount : lastCount;
      const openRoles = hcEst ? hcEst.openPositions : 0;
      const velocity = hcEst ? hcEst.hiringVelocity : '';
      const velocityColors = { surging: '#22c55e', rapid: '#60a5fa', growing: '#f59e0b', moderate: '#6b7280', declining: '#ef4444' };
      const vc = velocityColors[velocity] || '#6b7280';

      return `
        <div class="modal-headcount">
          <h4>
            <span>👥</span> Workforce Intelligence
            <span class="headcount-growth" style="color:${growth > 0 ? '#22c55e' : '#ef4444'};">${growth > 0 ? '+' : ''}${growth}% total growth</span>
          </h4>
          <div class="headcount-chart-row">
            <div class="headcount-chart-svg">
              <svg viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="hcGrad-${company.name.replace(/[^a-zA-Z0-9]/g,'')}" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#60a5fa" stop-opacity="0.3"/>
                    <stop offset="100%" stop-color="#60a5fa" stop-opacity="0.02"/>
                  </linearGradient>
                </defs>
                <path d="${areaPath}" fill="url(#hcGrad-${company.name.replace(/[^a-zA-Z0-9]/g,'')})" />
                <path d="${linePath}" fill="none" stroke="#60a5fa" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                ${points.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#60a5fa" stroke="#0a0f1a" stroke-width="1.5"/>`).join('')}
                ${points.map(p => `<text x="${p.x.toFixed(1)}" y="${(padT + chartH + 14).toFixed(1)}" text-anchor="middle" fill="rgba(255,255,255,0.4)" font-size="8" font-family="Space Grotesk,sans-serif">${p.date.slice(0,4)}</text>`).join('')}
              </svg>
            </div>
            <div class="headcount-stats-col">
              <div class="headcount-stat-main">
                <span class="headcount-number">${currentHc >= 1000 ? (currentHc/1000).toFixed(1) + 'K' : currentHc.toLocaleString()}</span>
                <span class="headcount-label">Current Team</span>
              </div>
              ${openRoles ? `<div class="headcount-stat"><span class="headcount-stat-val">${openRoles}</span><span class="headcount-stat-lbl">Open Roles</span></div>` : ''}
              ${velocity ? `<div class="headcount-stat"><span class="headcount-stat-val" style="color:${vc};">${velocity.toUpperCase()}</span><span class="headcount-stat-lbl">Hiring Velocity</span></div>` : ''}
              <div class="headcount-stat"><span class="headcount-stat-val">${dataPoints[0].count.toLocaleString()}</span><span class="headcount-stat-lbl">${dataPoints[0].date.slice(0,4)} Team</span></div>
            </div>
          </div>
        </div>
      `;
    })()}

    <div class="modal-actions">
      <a href="${getCompanyProfileUrl(company.name)}" class="modal-action-btn primary">
        📊 Full Profile
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17l9.2-9.2M17 17V7H7"/></svg>
      </a>
      ${company.rosLink ? `<a href="${company.rosLink}" target="_blank" rel="noopener" class="modal-action-btn">
        Read Coverage
      </a>` : ''}
      ${getCompanyWebsite(company.name) ? `<a href="${getCompanyWebsite(company.name)}" target="_blank" rel="noopener" class="modal-action-btn">
        🌐 Website
      </a>` : ''}
      <button class="modal-action-btn ${saved ? 'saved' : ''}" onclick="toggleBookmark('${company.name.replace(/'/g, "\\'")}'); openCompanyModal('${company.name.replace(/'/g, "\\'")}');">
        ${saved ? '★ Saved' : '☆ Save'}
      </button>
      ${(typeof TILVotes !== 'undefined') ? (function() {
        var vCount = TILVotes.getCount(company.name);
        var vVoted = TILVotes.hasVoted(company.name);
        return `<button class="modal-action-btn upvote-modal-btn ${vVoted ? 'voted' : ''}" data-upvote="${escapeAttr(company.name)}"
                        onclick="handleUpvoteClick('${company.name.replace(/'/g, "\\'")}', this);"
                        title="${vVoted ? 'Remove upvote' : 'Upvote — community ranking signal'}">
          <span class="upvote-icon">${vVoted ? '🔥' : '△'}</span>
          <span class="upvote-count" data-count-for="${escapeAttr(company.name)}">${vCount}</span>
          <span class="upvote-label">${vVoted ? 'Upvoted' : 'Upvote'}</span>
        </button>`;
      })() : ''}
      <button class="modal-action-btn" onclick="shareCompany('${company.name.replace(/'/g, "\\'")}')">
        ↗ Share
      </button>
      <a href="investors.html" class="modal-action-btn" style="font-size:12px;">
        🎯 Investors
      </a>
    </div>

    ${competitors.length > 0 ? `
      <div class="modal-competitors">
        <h4>Competitive Landscape</h4>
        <div class="competitors-grid">
          ${competitors.map(r => `
            <span class="competitor-chip" onclick="openCompanyModal('${r.name.replace(/'/g, "\\'")}')">
              ${r.name}
            </span>
          `).join('')}
        </div>
      </div>
    ` : ''}

    ${related.length > 0 ? `
      <div class="modal-similar">
        <h4><span>🔗</span> Similar Companies</h4>
        <div class="modal-similar-grid">
          ${related.map(r => {
            const sc = r.company;
            const sectorInfo2 = SECTORS[sc.sector] || { color: '#6b7280', icon: '' };
            const pct = Math.min(100, Math.round(r.similarity));
            const matchColor = pct >= 60 ? '#22c55e' : pct >= 40 ? '#60a5fa' : pct >= 20 ? '#f59e0b' : '#6b7280';
            return `
              <div class="modal-similar-card" onclick="openCompanyModal('${sc.name.replace(/'/g, "\\'")}')">
                <div class="similar-card-header">
                  <span class="similar-card-name">${sc.name}</span>
                  <span class="similar-match-badge" style="color:${matchColor};border-color:${matchColor}30;background:${matchColor}10;">${pct}%</span>
                </div>
                <div class="similar-card-meta">
                  <span class="similar-card-sector" style="color:${sectorInfo2.color};">${sectorInfo2.icon} ${sc.sector}</span>
                  <span class="similar-card-loc">${sc.location}</span>
                </div>
                ${sc.fundingStage ? `<span class="similar-card-stage">${sc.fundingStage}${sc.totalRaised ? ' · ' + sc.totalRaised : ''}</span>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}
  `;

  // Update URL
  const url = new URL(window.location);
  url.searchParams.set('company', company.name);
  window.history.pushState({}, '', url);

  openModal();
}

function shareCompany(companyName, btnEl) {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('company', companyName);
  const shareUrl = url.toString();

  if (navigator.clipboard) {
    navigator.clipboard.writeText(shareUrl).then(() => {
      // Find the share button specifically
      const btns = document.querySelectorAll('.modal-actions .modal-action-btn');
      let btn = null;
      btns.forEach(b => { if (b.textContent.includes('Share') || b.textContent.includes('Copied')) btn = b; });
      if (btn) {
        const original = btn.innerHTML;
        btn.innerHTML = '✓ Copied!';
        setTimeout(() => { btn.innerHTML = original; }, 1500);
      }
    });
  } else {
    // Fallback: select text via prompt
    prompt('Copy this link:', shareUrl);
  }
}

// ─── LOADING SKELETON UTILITIES ───
function showLoadingSkeletons() {
  // Add skeleton loaders to key grids
  const grids = [
    { id: 'company-grid', count: 6, type: 'card' },
    { id: 'innovator50-preview', count: 3, type: 'card' },
    { id: 'funding-tracker-grid', count: 5, type: 'row' },
    { id: 'movement-grid', count: 5, type: 'row' }
  ];

  grids.forEach(({ id, count, type }) => {
    const grid = document.getElementById(id);
    if (!grid) return;

    const skeletonClass = type === 'card' ? 'skeleton-card' : 'skeleton-row';
    const containerClass = type === 'card' ? 'loading-grid' : 'loading-list';

    grid.innerHTML = `<div class="loading-container ${containerClass}">
      ${Array(count).fill(`<div class="skeleton ${skeletonClass}"></div>`).join('')}
    </div>`;
  });
}

function hideLoadingSkeletons() {
  document.querySelectorAll('.loading-container').forEach(el => {
    el.classList.add('loaded');
    setTimeout(() => el.remove(), 300);
  });
}

function updateDataFreshness() {
  const freshnessEl = document.getElementById('data-freshness');
  const lastUpdatedEl = document.getElementById('last-updated');

  if (!freshnessEl || !lastUpdatedEl) return;

  if (typeof DATA_SOURCES !== 'undefined') {
    const companyDate = new Date(DATA_SOURCES.companies?.lastUpdated || '2020-01-01');
    const now = new Date();
    const daysSinceUpdate = Math.floor((now - companyDate) / (1000 * 60 * 60 * 24));

    let freshnessClass = 'fresh';
    let freshnessText = 'Data is fresh';

    if (daysSinceUpdate > 7) {
      freshnessClass = 'old';
      freshnessText = 'Data needs refresh';
    } else if (daysSinceUpdate > 3) {
      freshnessClass = 'stale';
      freshnessText = 'Data is slightly stale';
    }

    freshnessEl.innerHTML = `<span class="freshness-dot ${freshnessClass}"></span>${freshnessText}`;
    lastUpdatedEl.textContent = `Last updated: ${DATA_SOURCES.companies?.lastUpdated || 'Unknown'}`;
  }
}

// ─── SCROLL REVEAL ANIMATIONS ───
function initRevealAnimations() {
  const revealEls = document.querySelectorAll('.reveal-up, .reveal-scale');
  if (!revealEls.length) return;

  // Check for reduced motion preference
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    revealEls.forEach(el => el.classList.add('revealed'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -60px 0px' });

  revealEls.forEach(el => observer.observe(el));
}

// ─── COMMAND PALETTE (Cmd+K) ───
function initCommandPalette() {
  // Build palette overlay if not present
  let overlay = document.getElementById('cmdk-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'cmdk-overlay';
    overlay.id = 'cmdk-overlay';
    overlay.innerHTML = `
      <div class="cmdk-dialog" role="dialog" aria-modal="true" aria-label="Command palette">
        <div class="cmdk-input-row">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
          <input type="text" id="cmdk-input" placeholder="Search companies, pages, actions..." autocomplete="off">
          <kbd>ESC</kbd>
        </div>
        <div class="cmdk-results" id="cmdk-results"></div>
        <div class="cmdk-footer">
          <div class="cmdk-footer-hints">
            <span class="cmdk-footer-hint"><kbd>↑↓</kbd> navigate</span>
            <span class="cmdk-footer-hint"><kbd>↵</kbd> select</span>
            <span class="cmdk-footer-hint"><kbd>esc</kbd> close</span>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  const input = document.getElementById('cmdk-input');
  const results = document.getElementById('cmdk-results');
  let activeIndex = -1;
  let currentItems = [];

  // Build search index
  function buildIndex() {
    const items = [];

    // Companies
    if (typeof COMPANIES !== 'undefined') {
      COMPANIES.forEach(c => {
        items.push({
          type: 'company',
          icon: '🏢',
          title: c.name,
          subtitle: `${c.sector || ''} · ${c.stage || ''}`,
          action: () => {
            if (typeof showCompanyModal === 'function') showCompanyModal(c.name);
            else window.location.href = `company.html?c=${encodeURIComponent(c.name)}`;
          }
        });
      });
    }

    // Pages
    const pages = [
      { title: 'Home', subtitle: 'Main dashboard', icon: '🏠', url: 'index.html' },
      { title: 'Insights & Visualizations', subtitle: 'Charts and data views', icon: '📊', url: 'visualizations.html' },
      { title: 'Investors', subtitle: 'Investor network intelligence', icon: '💰', url: 'investors.html' },
      { title: 'Talent & Jobs', subtitle: 'Founder DNA, hiring signals', icon: '👥', url: 'jobs.html' },
      { title: 'Valuations', subtitle: 'Revenue, multiples, IPO tracker', icon: '📈', url: 'valuations.html' },
      { title: 'Earnings Signals', subtitle: 'Extracted signals from earnings calls', icon: '🎙️', url: 'earnings-signals.html' },
      { title: 'Government Radar', subtitle: 'Contracts, SBIR, clearance', icon: '🏛️', url: 'govradar.html' },
      { title: 'Regulatory', subtitle: 'Federal Register, compliance', icon: '📋', url: 'regulatory.html' },
    ];
    pages.forEach(p => {
      items.push({
        type: 'page',
        icon: p.icon,
        title: p.title,
        subtitle: p.subtitle,
        action: () => { window.location.href = p.url; }
      });
    });

    // Sections (on homepage)
    const sections = document.querySelectorAll('section[id]');
    sections.forEach(s => {
      const header = s.querySelector('h2');
      if (header) {
        items.push({
          type: 'section',
          icon: '§',
          title: header.textContent.trim(),
          subtitle: 'Jump to section',
          action: () => { s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        });
      }
    });

    // Actions
    items.push({
      type: 'action',
      icon: '📥',
      title: 'Export CSV',
      subtitle: 'Download company data',
      shortcut: '',
      action: () => { if (typeof exportCompanyList === 'function') exportCompanyList(); }
    });

    return items;
  }

  function renderResults(query) {
    const index = buildIndex();
    const q = query.toLowerCase().trim();

    if (!q) {
      // Show recent/popular
      currentItems = index.filter(i => i.type === 'page' || i.type === 'action');
      renderItemList(currentItems, 'Quick Access');
      return;
    }

    // Fuzzy match
    currentItems = index.filter(i => {
      const haystack = (i.title + ' ' + (i.subtitle || '')).toLowerCase();
      return q.split(' ').every(word => haystack.includes(word));
    }).slice(0, 20);

    if (currentItems.length === 0) {
      results.innerHTML = '<div class="cmdk-empty">No results found</div>';
      return;
    }

    // Group by type
    const groups = {};
    currentItems.forEach(i => {
      const label = { company: 'Companies', page: 'Pages', section: 'Sections', action: 'Actions' }[i.type] || 'Results';
      if (!groups[label]) groups[label] = [];
      groups[label].push(i);
    });

    let html = '';
    let flatIndex = 0;
    for (const [label, items] of Object.entries(groups)) {
      html += `<div class="cmdk-group-label">${label}</div>`;
      items.forEach(item => {
        html += `<div class="cmdk-item${flatIndex === activeIndex ? ' active' : ''}" data-index="${flatIndex}">
          <div class="cmdk-item-icon">${item.icon}</div>
          <div class="cmdk-item-text">
            <div class="cmdk-item-title">${item.title}</div>
            ${item.subtitle ? `<div class="cmdk-item-subtitle">${item.subtitle}</div>` : ''}
          </div>
          ${item.shortcut ? `<div class="cmdk-item-shortcut"><kbd>${item.shortcut}</kbd></div>` : ''}
        </div>`;
        flatIndex++;
      });
    }
    results.innerHTML = html;

    // Click handlers
    results.querySelectorAll('.cmdk-item').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.index);
        if (currentItems[idx]) {
          closePalette();
          currentItems[idx].action();
        }
      });
    });
  }

  function renderItemList(items, label) {
    let html = `<div class="cmdk-group-label">${label}</div>`;
    items.forEach((item, i) => {
      html += `<div class="cmdk-item${i === activeIndex ? ' active' : ''}" data-index="${i}">
        <div class="cmdk-item-icon">${item.icon}</div>
        <div class="cmdk-item-text">
          <div class="cmdk-item-title">${item.title}</div>
          ${item.subtitle ? `<div class="cmdk-item-subtitle">${item.subtitle}</div>` : ''}
        </div>
      </div>`;
    });
    results.innerHTML = html;

    results.querySelectorAll('.cmdk-item').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.index);
        if (items[idx]) {
          closePalette();
          items[idx].action();
        }
      });
    });
  }

  function openPalette() {
    overlay.classList.add('active');
    input.value = '';
    activeIndex = -1;
    renderResults('');
    setTimeout(() => input.focus(), 50);
  }

  function closePalette() {
    overlay.classList.remove('active');
    input.value = '';
    activeIndex = -1;
  }

  function selectItem(index) {
    if (index >= 0 && index < currentItems.length) {
      closePalette();
      currentItems[index].action();
    }
  }

  function updateActiveItem() {
    results.querySelectorAll('.cmdk-item').forEach((el, i) => {
      el.classList.toggle('active', i === activeIndex);
    });
    // Scroll active into view
    const activeEl = results.querySelector('.cmdk-item.active');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  }

  // Event listeners
  input.addEventListener('input', () => {
    activeIndex = 0;
    renderResults(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = Math.min(activeIndex + 1, currentItems.length - 1);
      updateActiveItem();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = Math.max(activeIndex - 1, 0);
      updateActiveItem();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      selectItem(activeIndex);
    } else if (e.key === 'Escape') {
      closePalette();
    }
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closePalette();
  });

  // Global shortcut: Cmd+K / Ctrl+K
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      if (overlay.classList.contains('active')) closePalette();
      else openPalette();
    }
  });
}

// ─── KEYBOARD NAV STATE ───
let _highlightedCardIndex = -1;

function highlightCompanyCard(direction) {
  const cards = document.querySelectorAll('.company-card');
  if (!cards.length) return;

  // Remove existing highlight
  cards.forEach(c => c.classList.remove('card-highlighted'));

  if (direction === 'next') {
    _highlightedCardIndex = Math.min(_highlightedCardIndex + 1, cards.length - 1);
  } else {
    _highlightedCardIndex = Math.max(_highlightedCardIndex - 1, 0);
  }

  const card = cards[_highlightedCardIndex];
  card.classList.add('card-highlighted');
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ─── KEYBOARD SHORTCUTS ───
function initKeyboardShortcuts() {
  let chordPrefix = null;
  let chordTimeout = null;

  // Build shortcuts help overlay
  let helpOverlay = document.querySelector('.shortcuts-overlay');
  if (!helpOverlay) {
    helpOverlay = document.createElement('div');
    helpOverlay.className = 'shortcuts-overlay';
    helpOverlay.innerHTML = `
      <div class="shortcuts-dialog">
        <h3>Keyboard Shortcuts</h3>
        <div class="shortcuts-group">
          <div class="shortcuts-group-title">Navigation</div>
          <div class="shortcut-row"><span class="shortcut-label">Command palette</span><div class="shortcut-keys"><kbd>⌘</kbd><kbd>K</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Go to Home</span><div class="shortcut-keys"><kbd>G</kbd><kbd>H</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Go to Gov Radar</span><div class="shortcut-keys"><kbd>G</kbd><kbd>G</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Go to Valuations</span><div class="shortcut-keys"><kbd>G</kbd><kbd>V</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Go to Investors</span><div class="shortcut-keys"><kbd>G</kbd><kbd>I</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Go to Talent</span><div class="shortcut-keys"><kbd>G</kbd><kbd>T</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Go to Deal Flow</span><div class="shortcut-keys"><kbd>G</kbd><kbd>D</kbd></div></div>
        </div>
        <div class="shortcuts-group">
          <div class="shortcuts-group-title">Company Cards</div>
          <div class="shortcut-row"><span class="shortcut-label">Next card</span><div class="shortcut-keys"><kbd>J</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Previous card</span><div class="shortcut-keys"><kbd>K</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Open highlighted card</span><div class="shortcut-keys"><kbd>Enter</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Toggle compare</span><div class="shortcut-keys"><kbd>C</kbd></div></div>
        </div>
        <div class="shortcuts-group">
          <div class="shortcuts-group-title">Actions</div>
          <div class="shortcut-row"><span class="shortcut-label">Focus search</span><div class="shortcut-keys"><kbd>/</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Close dialog</span><div class="shortcut-keys"><kbd>Esc</kbd></div></div>
          <div class="shortcut-row"><span class="shortcut-label">Show shortcuts</span><div class="shortcut-keys"><kbd>?</kbd></div></div>
        </div>
      </div>
    `;
    document.body.appendChild(helpOverlay);
  }

  function showHelp() { helpOverlay.classList.add('active'); }
  function hideHelp() { helpOverlay.classList.remove('active'); }

  helpOverlay.addEventListener('click', (e) => {
    if (e.target === helpOverlay) hideHelp();
  });

  const chordRoutes = {
    'h': 'index.html',
    'g': 'govradar.html',
    'v': 'valuations.html',
    'i': 'investors.html',
    't': 'jobs.html',
    'd': 'earnings-signals.html',
    'r': 'regulatory.html',
  };

  document.addEventListener('keydown', (e) => {
    // Skip if user is typing in an input
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
    // Skip if modifier keys are held (except for Cmd+K handled by command palette)
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const key = e.key.toLowerCase();

    // Handle chord second key
    if (chordPrefix === 'g') {
      clearTimeout(chordTimeout);
      chordPrefix = null;
      if (chordRoutes[key]) {
        e.preventDefault();
        window.location.href = chordRoutes[key];
        return;
      }
    }

    // Start chord
    if (key === 'g') {
      chordPrefix = 'g';
      chordTimeout = setTimeout(() => { chordPrefix = null; }, 800);
      return;
    }

    // Skip card shortcuts if a modal is open
    const modalOpen = document.querySelector('.modal-overlay.active, #modal-overlay.active, #company-modal.active, .shortcuts-overlay.active');

    // Single-key shortcuts
    switch (key) {
      case '/':
        e.preventDefault();
        const searchInput = document.getElementById('global-search') || document.getElementById('cmdk-input');
        if (searchInput) searchInput.focus();
        break;
      case '?':
        showHelp();
        break;
      case 'escape':
        hideHelp();
        break;
      case 'j':
        if (!modalOpen) { highlightCompanyCard('next'); }
        break;
      case 'k':
        if (!modalOpen) { highlightCompanyCard('prev'); }
        break;
      case 'enter':
        if (!modalOpen && _highlightedCardIndex >= 0) {
          const cards = document.querySelectorAll('.company-card');
          if (cards[_highlightedCardIndex]) {
            cards[_highlightedCardIndex].click();
          }
        }
        break;
      case 'c':
        if (!modalOpen && _highlightedCardIndex >= 0) {
          const cards = document.querySelectorAll('.company-card');
          const card = cards[_highlightedCardIndex];
          if (card) {
            const compareBtn = card.querySelector('.compare-btn');
            if (compareBtn) compareBtn.click();
          }
        }
        break;
    }
  });

  // Also handle '?' which requires shift on most keyboards
  document.addEventListener('keypress', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
    if (e.key === '?') {
      e.preventDefault();
      if (helpOverlay.classList.contains('active')) hideHelp();
      else showHelp();
    }
  });
}

// ─── WEEKLY MOVERS: Previous-week score deltas ───
// PREV_WEEK_SCORES is loaded from data.js

function getScoreDelta(companyName) {
  if (!PREV_WEEK_SCORES || typeof INNOVATOR_SCORES === 'undefined') return null;
  const current = INNOVATOR_SCORES.find(s => s.company === companyName);
  const prev = PREV_WEEK_SCORES.find(s => s.company === companyName);
  if (!current || !prev) return null;
  const delta = (current.composite || 0) - (prev.composite || 0);
  if (Math.abs(delta) < 2) return null;
  return delta;
}

function renderMoversSection() {
  const container = document.getElementById('movers-content');
  const section = document.getElementById('weekly-movers');
  if (!container || !section) return;
  if (!PREV_WEEK_SCORES || typeof INNOVATOR_SCORES === 'undefined') return;

  const deltas = INNOVATOR_SCORES.map(s => {
    const prev = PREV_WEEK_SCORES.find(p => p.company === s.company);
    if (!prev) return null;
    return { company: s.company, current: s.composite, delta: (s.composite || 0) - (prev.composite || 0) };
  }).filter(d => d && Math.abs(d.delta) >= 1);

  if (deltas.length === 0) return;

  const risers = deltas.filter(d => d.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 5);
  const fallers = deltas.filter(d => d.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 5);

  if (risers.length === 0 && fallers.length === 0) return;

  const renderList = (items, direction) => items.map(item => `
    <div class="mover-item" onclick="openCompanyModal('${item.company.replace(/'/g, "\\'")}')">
      <span class="mover-name">${item.company}</span>
      <span class="mover-score">
        ${item.current.toFixed(0)} IS
        <span class="score-delta ${direction === 'up' ? 'delta-up' : 'delta-down'}">
          ${direction === 'up' ? '\u25B2' : '\u25BC'} ${Math.abs(item.delta).toFixed(0)}
        </span>
      </span>
    </div>
  `).join('');

  container.innerHTML = `
    <div class="movers-grid">
      ${risers.length ? `<div class="movers-column">
        <h3>\u25B2 Top Risers</h3>
        ${renderList(risers, 'up')}
      </div>` : ''}
      ${fallers.length ? `<div class="movers-column">
        <h3>\u25BC Biggest Drops</h3>
        ${renderList(fallers, 'down')}
      </div>` : ''}
    </div>
  `;

  section.style.display = '';
}

// ─── CONVICTION STACK ───
function renderConvictionStack() {
  var container = document.getElementById('conviction-stack-content');
  if (!container || typeof FIELD_NOTES === 'undefined' || !FIELD_NOTES.length) return;

  var convictionOrder = { 'strong-buy': 0, 'buy': 1, 'watch': 2, 'caution': 3 };
  var notes = FIELD_NOTES.slice()
    .filter(function(n) { return n.conviction; })
    .sort(function(a, b) { return (convictionOrder[a.conviction] || 9) - (convictionOrder[b.conviction] || 9); });

  var badges = {
    'strong-buy': { label: 'STRONG BUY', cls: 'cs-strong-buy', icon: '\u{1F7E2}' },
    'buy': { label: 'BUY', cls: 'cs-buy', icon: '\u{1F535}' },
    'watch': { label: 'WATCH', cls: 'cs-watch', icon: '\u{1F7E1}' },
    'caution': { label: 'CAUTION', cls: 'cs-caution', icon: '\u{1F534}' }
  };

  function noteHTML(note) {
    var b = badges[note.conviction] || badges['watch'];
    var company = (typeof COMPANIES !== 'undefined') ? COMPANIES.find(function(c) { return c.name === note.company; }) : null;
    var sector = company ? company.sector : '';
    var sectorInfo = (typeof SECTORS !== 'undefined' && sector) ? SECTORS[sector] : { icon: '\u{1F52C}', color: '#6b7280' };

    return '<a href="company.html?slug=' + companyToSlug(note.company) + '" class="cs-item">' +
      '<div class="cs-item-left">' +
        '<span class="cs-badge ' + b.cls + '">' + b.icon + ' ' + b.label + '</span>' +
        '<div class="cs-company">' +
          '<span class="cs-company-name">' + escapeHtml(note.company) + '</span>' +
          '<span class="cs-sector" style="color:' + sectorInfo.color + ';">' + sectorInfo.icon + ' ' + escapeHtml(sector) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="cs-item-right">' +
        '<p class="cs-insight">' + escapeHtml(truncate(note.insight, 140)) + '</p>' +
        '<span class="cs-source">' + escapeHtml(note.source || '') + '</span>' +
      '</div>' +
    '</a>';
  }

  if (typeof paginateList === 'function') {
    paginateList(container, notes, noteHTML, { initialCount: 10, stepSize: 10, label: 'convictions', wrapperTag: 'div', wrapperClass: 'conviction-stack-list' });
  } else {
    var html = '<div class="conviction-stack-list">' + notes.map(noteHTML).join('') + '</div>';
    container.innerHTML = html;
  }
}

// ─── APP INITIALIZATION ───
document.addEventListener('DOMContentLoaded', () => {
  // Show loading skeletons immediately
  showLoadingSkeletons();

  // Render weekly movers (PREV_WEEK_SCORES loaded from data.js)
  renderMoversSection();

  // Safe init helper — prevents one broken section from taking down the page
  function safeInit(fn, name) {
    try { fn(); } catch (e) { console.error('[TIL] ' + (name || fn.name) + ' failed:', e); }
  }

  // When community vote counts arrive (async, after first auth-ready roundtrip),
  // patch the rendered cards in place instead of re-rendering the whole grid.
  if (typeof TILVotes !== 'undefined' && TILVotes.onChange) {
    TILVotes.onChange(function(state) {
      document.querySelectorAll('[data-count-for]').forEach(function(el) {
        var name = el.getAttribute('data-count-for');
        el.textContent = state.counts[name] || 0;
      });
      document.querySelectorAll('[data-upvote]').forEach(function(btn) {
        var name = btn.getAttribute('data-upvote');
        var voted = state.myVotes.has(name);
        btn.classList.toggle('voted', voted);
        var icon = btn.querySelector('.upvote-icon');
        if (icon) icon.textContent = voted ? '🔥' : '△';
      });
    });
  }

  // ── EAGER: Global UI that must run immediately ──
  try { initStats(); } catch (e) { /* non-critical */ }
  safeInit(initSearch);
  safeInit(initScrollAnimations);
  safeInit(initMobileMenu);
  safeInit(initModal);
  safeInit(initKeyboard);
  safeInit(initURLState);
  safeInit(initSmoothScroll);
  safeInit(() => updateResultsCount(COMPANIES.length), 'updateResultsCount');
  safeInit(initPremiumFeatures);
  safeInit(initSectionTimestamps);
  safeInit(initSectionNav);
  safeInit(initProgressiveDisclosure);
  safeInit(initOpti);
  safeInit(initRevealAnimations);
  safeInit(initCommandPalette);
  safeInit(initKeyboardShortcuts);

  // ── LAZY: Section-specific init deferred until visible ──
  // Map of section IDs → functions to fire when that section enters the viewport
  var lazySections = {
    'discovery-hub':          [initDiscoveryHub],
    'companies':              [initFilters, renderFirstCompanies, initCompare, initMarketMap, initDatabaseViewToggle],
    'news-ticker':            [initNewsTicker],
    // 'intelligence-hub': REMOVED — redundant with Signals + Alerts panel was unreliable
    // 'capital-flows': REMOVED — fabricated amounts (Anthropic $380B etc.). Revenue moved to valuations.html
    // 'funding-tracker': REMOVED — same reason
    // 'market-pulse': REMOVED — stock prices now shown on company cards
    'growth-signals':         [initGrowthSignals],
    'leaderboard':            [initLeaderboard, initEfficiencyLeaderboard],
    'trl-rankings':           [initTRLDashboard],
    'mafia-explorer':         [initMafiaExplorer],
    'request-for-startups':   [initRequestForStartups],
    // 'conviction-stack': MOVED to portfolio-builder
    'innovator50':            [initInnovator50, renderIL30Showcase],
    'events':                 [initEvents],
    'podcast-section':        [initPodcastSection],
    'momentum':               [initSectorMomentum],
    // 'ipo-pipeline': REMOVED — moved to valuations.html IPO Readiness Tracker
    'innovator-scores':       [initInnovatorScores],
    'gov-demand':             [initGovContracts],
    'patent-intel':           [initPatentIntel],
    // 'predictive-scores': REMOVED — arbitrary heuristics without external validation
    'network-graph':          [initNetworkGraph],
    'competitive-battlefield':[initBattlefieldMap],
    'portfolio-builder':      [initPortfolioBuilder],
    // conviction-stack REMOVED entirely
    // 'anomaly-alerts': REMOVED — Hot This Week section deleted (redundant with Growth Signals)
    // 'sector-reports': REMOVED
    'historical-tracking':    [initHistoricalTracking],
    'thesis-collision':       [initThesisCollision]
  };

  // IntersectionObserver: fires each section's init functions once when it enters viewport
  if ('IntersectionObserver' in window) {
    var lazyObserver = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (!entry.isIntersecting) return;
        var id = entry.target.id;
        var fns = lazySections[id];
        if (fns) {
          fns.forEach(function(fn) { safeInit(fn); });
          delete lazySections[id];  // Only run once
        }
        lazyObserver.unobserve(entry.target);
      });
    }, { rootMargin: '200px' });  // Start loading 200px before section enters viewport

    Object.keys(lazySections).forEach(function(id) {
      var el = document.getElementById(id);
      if (el) {
        lazyObserver.observe(el);
      } else if (!document.body.hasAttribute('data-til-no-fallback')) {
        // Section not in DOM — init immediately as fallback (may be on another page).
        // index.html, companies.html and lab.html (15 Oct 2026) opt out: their
        // sections are split across pages by design, so the fallback would only
        // throw on missing grids.
        lazySections[id].forEach(function(fn) { safeInit(fn); });
      }
    });
  } else {
    // Fallback for old browsers: init everything immediately
    Object.keys(lazySections).forEach(function(id) {
      lazySections[id].forEach(function(fn) { safeInit(fn); });
    });
  }

  // Always hide loading skeletons and update freshness, even if some inits failed
  hideLoadingSkeletons();
  updateDataFreshness();
});

// ─── STATS COUNTER ───
function initStats() {
  const companyCount = COMPANIES.length;
  const sectorCount = Object.keys(SECTORS).length;
  const countries = new Set(COMPANIES.map(c => getCountry(c.state, c.location)));
  const countryCount = countries.size;

  // Calculate total tracked funding
  let totalFunding = 0;
  COMPANIES.forEach(c => {
    if (c.totalRaised) {
      const match = c.totalRaised.match(/([\d.]+)\s*(B|M|K)?/i);
      if (match) {
        let val = parseFloat(match[1]);
        const unit = (match[2] || '').toUpperCase();
        if (unit === 'B') val *= 1000;
        else if (unit === 'K') val *= 0.001;
        // M is the base unit
        totalFunding += val;
      }
    }
  });

  animateCounter('company-count', companyCount);
  animateCounter('sector-count', sectorCount);
  animateCounter('country-count', countryCount);

  // Update inline hero subtitle count dynamically
  const inlineCount = document.getElementById('company-count-inline');
  if (inlineCount) inlineCount.textContent = companyCount;

  // Update all hardcoded company count references dynamically
  const whyCount = document.getElementById('why-company-count');
  if (whyCount) whyCount.textContent = companyCount + '+';
  document.querySelectorAll('.dynamic-company-count').forEach(el => {
    el.textContent = companyCount;
  });

  // Dynamic VC firm count
  const vcCountEl = document.getElementById('dynamic-vc-count');
  if (vcCountEl && typeof VC_FIRMS !== 'undefined') {
    vcCountEl.textContent = VC_FIRMS.length;
  }

  // Dynamic thesis cluster count
  const thesisCountEl = document.getElementById('dynamic-thesis-count');
  if (thesisCountEl) {
    const clusters = new Set(COMPANIES.map(c => c.thesisCluster).filter(Boolean));
    thesisCountEl.textContent = clusters.size;
  }

  // Format funding as $XXB+
  const fundingEl = document.getElementById('funding-count');
  if (fundingEl) {
    const fundingB = (totalFunding / 1000).toFixed(0);
    animateCounter('funding-count', parseInt(fundingB), { prefix: '$', suffix: 'B+' });
  }

  // Last updated
  const updatedEl = document.getElementById('last-updated');
  if (updatedEl && typeof LAST_UPDATED !== 'undefined') {
    updatedEl.textContent = `Last updated: ${LAST_UPDATED}`;
  }

}

// Display section-specific timestamps
function resolveDataSourceDate(key) {
  // Auto-resolve dates from live data when DATA_SOURCES has "auto"
  const today = new Date().toISOString().slice(0, 10);
  try {
    if (key === 'news' && typeof COMPANY_SIGNALS !== 'undefined' && COMPANY_SIGNALS.length > 0) return today;
    if (key === 'secFilings' && typeof SEC_FILINGS_LIVE !== 'undefined' && SEC_FILINGS_LIVE.length > 0) {
      return SEC_FILINGS_LIVE[0]?.date || today;
    }
    if (key === 'govContracts' && typeof GOV_CONTRACTS_AUTO !== 'undefined' && GOV_CONTRACTS_AUTO.length > 0) {
      return GOV_CONTRACTS_AUTO[0]?.lastUpdated || today;
    }
    if (key === 'stocks' && typeof STOCK_PRICES !== 'undefined' && Object.keys(STOCK_PRICES).length > 0) {
      const first = Object.values(STOCK_PRICES)[0];
      return first?.lastUpdated?.slice(0, 10) || today;
    }
    if (key === 'patents' && typeof PATENT_INTEL !== 'undefined' && PATENT_INTEL.length > 0) return today;
  } catch(e) { /* ignore */ }
  return today;
}

// Sections backed by curated/editorial datasets (TRL_RANKINGS, PATENT_INTEL)
// must never wear a live-data badge — the rows update on editorial passes,
// not on a cron, so a "Live · Daily" label would misrepresent freshness.
const CURATED_BADGE_SECTIONS = new Set(['trl-rankings', 'patent-intel']);

function addSectionTimestamp(sectionId, dataSourceKey) {
  if (typeof DATA_SOURCES === 'undefined') return;
  const section = document.getElementById(sectionId);
  if (!section) return;

  const source = DATA_SOURCES[dataSourceKey];
  if (!source) return;

  const header = section.querySelector('.section-header');
  if (!header) return;

  // Check if timestamp already exists
  if (header.querySelector('.section-timestamp')) return;

  if (CURATED_BADGE_SECTIONS.has(sectionId)) {
    const curatedTs = document.createElement('div');
    curatedTs.className = 'section-timestamp';
    curatedTs.innerHTML = `<span class="timestamp-dot" style="color:#6b7280">●</span> Curated`;
    curatedTs.title = `Editorially curated dataset — updated on review passes, not on a live schedule.\nSource: ${source.source}`;
    header.appendChild(curatedTs);
    return;
  }

  // Resolve "auto" dates from live data
  const dateStr = source.lastUpdated === 'auto' ? resolveDataSourceDate(dataSourceKey) : source.lastUpdated;

  // Calculate freshness level
  const updateDate = new Date(dateStr);
  const now = new Date();
  const diffHours = Math.floor((now - updateDate) / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);

  let freshnessClass = '';
  let freshnessLabel = '';
  let dotColor = '#22c55e'; // green
  if (diffHours < 12) {
    freshnessClass = 'live';
    freshnessLabel = 'Live';
    dotColor = '#22c55e';
  } else if (diffHours < 48) {
    freshnessClass = 'fresh';
    freshnessLabel = `${diffHours}h ago`;
    dotColor = '#22c55e';
  } else if (diffDays < 7) {
    freshnessClass = 'stale';
    freshnessLabel = `${diffDays}d ago`;
    dotColor = '#f59e0b';
  } else {
    freshnessClass = 'offline';
    freshnessLabel = `${diffDays}d ago`;
    dotColor = '#ef4444';
  }

  const timestamp = document.createElement('div');
  timestamp.className = `section-timestamp ${freshnessClass}`;
  timestamp.innerHTML = `<span class="timestamp-dot" style="color:${dotColor}">●</span> ${freshnessLabel} · ${source.frequency}`;
  timestamp.title = `Last updated: ${dateStr}\nSource: ${source.source}\nFrequency: ${source.frequency}`;
  header.appendChild(timestamp);
}

// ═══════════════════════════════════════════════════════
// STICKY SECTION NAVIGATION — Quick-jump sidebar
// ═══════════════════════════════════════════════════════
function initSectionNav() {
  const nav = document.getElementById('section-nav');
  if (!nav) return;

  const dots = nav.querySelectorAll('.section-nav-dot');
  if (!dots.length) return;

  // Show nav when user scrolls past hero section
  const hero = document.querySelector('.hero');
  if (hero) {
    const heroObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          nav.classList.remove('visible');
        } else {
          nav.classList.add('visible');
        }
      });
    }, { threshold: 0.3 });
    heroObserver.observe(hero);
  }

  // Track which section is currently in view
  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const id = entry.target.id;
        dots.forEach(dot => {
          dot.classList.toggle('active', dot.dataset.section === id);
        });
      }
    });
  }, {
    rootMargin: '-20% 0px -60% 0px',
    threshold: 0
  });

  // Observe all sections referenced in the nav
  dots.forEach(dot => {
    const section = document.getElementById(dot.dataset.section);
    if (section) {
      sectionObserver.observe(section);
    }
  });

  // Smooth scroll on click
  dots.forEach(dot => {
    dot.addEventListener('click', (e) => {
      e.preventDefault();
      const section = document.getElementById(dot.dataset.section);
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

// ═══════════════════════════════════════════════════════
// PROGRESSIVE DISCLOSURE — Collapse secondary tabs
// ═══════════════════════════════════════════════════════
function initProgressiveDisclosure() {
  // Predictive Analytics: show first 3 tabs, collapse rest
  const predictiveTabs = document.querySelector('.predictive-tabs');
  if (predictiveTabs) {
    const tabs = predictiveTabs.querySelectorAll('.predictive-tab');
    if (tabs.length > 3) {
      // Hide tabs after 3rd
      tabs.forEach((tab, i) => {
        if (i >= 3) {
          tab.style.display = 'none';
          tab.dataset.collapsed = 'true';
        }
      });
      // Add "Show more" toggle
      const toggle = document.createElement('button');
      toggle.className = 'predictive-tab disclosure-toggle';
      toggle.textContent = '+ More analysis';
      toggle.style.cssText = 'opacity:0.6;font-size:12px;border-style:dashed;';
      toggle.addEventListener('click', () => {
        const collapsed = predictiveTabs.querySelectorAll('[data-collapsed="true"]');
        collapsed.forEach(t => {
          t.style.display = '';
          delete t.dataset.collapsed;
        });
        toggle.remove();
      });
      predictiveTabs.appendChild(toggle);
    }
  }

  // Intelligence Hub: show first 3 tabs, collapse last
  const intelTabs = document.querySelector('.intel-hub-tabs');
  if (intelTabs) {
    const tabs = intelTabs.querySelectorAll('.intel-hub-tab');
    if (tabs.length > 3) {
      tabs.forEach((tab, i) => {
        if (i >= 3) {
          tab.style.display = 'none';
          tab.dataset.collapsed = 'true';
        }
      });
      const toggle = document.createElement('button');
      toggle.className = 'intel-hub-tab disclosure-toggle';
      toggle.textContent = '+ More';
      toggle.style.cssText = 'opacity:0.6;font-size:12px;border-style:dashed;';
      toggle.addEventListener('click', () => {
        const collapsed = intelTabs.querySelectorAll('[data-collapsed="true"]');
        collapsed.forEach(t => {
          t.style.display = '';
          delete t.dataset.collapsed;
        });
        toggle.remove();
      });
      intelTabs.appendChild(toggle);
    }
  }
}

// Initialize all section timestamps for data freshness visibility
function initSectionTimestamps() {
  // Map section IDs to their data source keys
  // These show when each type of data was last refreshed
  const sectionMappings = {
    // News & Signals (RSS feeds, every 4 hours)
    'intelligence-hub': 'news',
    'market-pulse': 'news',

    // Government & Regulatory (Daily automated updates)
    'gov-contracts': 'govContracts',
    'patent-intel': 'patents',

    // Funding & Deals (Daily from press releases)
    'capital-flows': 'fundingRounds',
    'funding-tracker': 'fundingRounds',
    'deal-tracker': 'fundingRounds',

    // Company Database (Daily + Manual enrichment)
    'companies': 'companies',
    'leaderboard': 'companies',
    'innovator-scores': 'companies',

    // Market & Sector Intelligence (Weekly)
    'momentum': 'companies',
    'ipo-pipeline': 'secFilings',
    'trl-rankings': 'companies',
    'market-map': 'companies',
    'predictive-scores': 'companies',
    'network-graph': 'companies',
    'mafia-explorer': 'companies',
    'historical-tracking': 'companies',
    'request-for-startups': 'companies',

    // Stock data (Every 6 hours)
    'stock-intel': 'stocks'
  };

  // Apply timestamps to each section that has a .section-header
  Object.entries(sectionMappings).forEach(([sectionId, dataSourceKey]) => {
    addSectionTimestamp(sectionId, dataSourceKey);
  });
}

// Get founder connection data for a company
function getFounderConnection(companyName) {
  if (typeof FOUNDER_CONNECTIONS === 'undefined') return null;
  return FOUNDER_CONNECTIONS[companyName] || null;
}

// Render founder connection badge for company modals
function renderFounderConnectionBadge(companyName) {
  const connection = getFounderConnection(companyName);
  if (!connection) return '';

  if (connection.metFounder) {
    return `
      <div class="founder-connection-badge met">
        <span class="connection-icon">🤝</span>
        <span>ROS has met with this founder</span>
      </div>
    `;
  }

  return '';
}

// Render exclusive founder quote for company modals
function renderFounderQuote(companyName) {
  const connection = getFounderConnection(companyName);
  if (!connection || !connection.exclusiveQuote) return '';

  return `
    <div class="founder-exclusive-quote">
      <div class="quote-label">💎 Exclusive Quote</div>
      <div class="quote-text">"${connection.exclusiveQuote}"</div>
    </div>
  `;
}

// ─── DISCOVERY HUB (New unified map + database tabs) ───
let discoveryMap = null;
let discoveryViewLimit = 24;

function initDiscoveryHub() {
  // Initialize the map directly (no tabs anymore - map is always visible)
  initDiscoveryMap();

  // Update map stats
  updateMapStats();
}

// Helper function to group companies by location and calculate offsets
function getCompanyLocationGroups(companies) {
  const locationGroups = {};
  companies.forEach(company => {
    if (!company.lat || !company.lng) return;
    const key = `${company.lat.toFixed(4)},${company.lng.toFixed(4)}`;
    if (!locationGroups[key]) {
      locationGroups[key] = [];
    }
    locationGroups[key].push(company);
  });
  return locationGroups;
}

function getMarkerOffset(index, groupSize) {
  if (groupSize <= 1) return { lat: 0, lng: 0 };
  // Use golden angle spiral for nice distribution
  const angle = (index * 137.5) * (Math.PI / 180);
  const radius = 0.02 + (index * 0.015);
  return {
    lat: radius * Math.cos(angle),
    lng: radius * Math.sin(angle)
  };
}

function initDiscoveryMap() {
  if (typeof L === 'undefined') {
    // Leaflet not loaded — fail silent in production
    return;
  }

  const mapEl = document.getElementById('innovators-map-primary');
  if (!mapEl || discoveryMap) return;

  discoveryMap = L.map('innovators-map-primary', {
    center: [25, 0],
    zoom: 2,
    minZoom: 2,
    maxZoom: 12,
    scrollWheelZoom: true,
    zoomControl: true
  });

  // Dark tile layer (CARTO basemaps need an API key; keyless tiles say "API KEY REQUIRED")
  const CARTO_API_KEY = 'cb1_3sea_1_eae8aeaaadc19f9306a0da40';
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=' + CARTO_API_KEY, {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19
  }).addTo(discoveryMap);

  // Group companies by location to handle overlaps
  const locationGroups = getCompanyLocationGroups(COMPANIES);

  // Add markers with offset for overlapping locations
  Object.values(locationGroups).forEach(group => {
    group.forEach((company, index) => {
      const sectorInfo = SECTORS[company.sector] || { color: '#6b7280', icon: '' };
      const offset = getMarkerOffset(index, group.length);

      const markerHtml = `<div class="custom-marker" style="background:${sectorInfo.color};">
        <span class="marker-icon">${sectorInfo.icon}</span>
      </div>`;

      const icon = L.divIcon({
        html: markerHtml,
        className: 'marker-container',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const marker = L.marker([company.lat + offset.lat, company.lng + offset.lng], { icon });

      const popupContent = `
        <div class="map-popup">
          <div class="popup-sector" style="color:${sectorInfo.color}">${sectorInfo.icon} ${company.sector}</div>
          <h3>${company.name}</h3>
          ${company.founder ? `<p class="popup-founder">${company.founder}</p>` : ''}
          <p class="popup-location">${company.location}</p>
          <p class="popup-desc">${company.description.substring(0, 140)}...</p>
          <button class="popup-link" onclick="openCompanyModal('${company.name.replace(/'/g, "\\'")}')">View Details &rarr;</button>
        </div>
      `;

      marker.bindPopup(popupContent, { maxWidth: 300 });
      marker.addTo(discoveryMap);
    });
  });
}

function updateMapStats() {
  const mapCompanyCount = document.getElementById('map-company-count');
  const mapCountryCount = document.getElementById('map-country-count');

  if (mapCompanyCount) {
    mapCompanyCount.textContent = COMPANIES.length;
  }

  if (mapCountryCount) {
    const countries = new Set(COMPANIES.map(c => getCountry(c.state, c.location)));
    mapCountryCount.textContent = countries.size;
  }
}

function renderDiscoveryGrid() {
  const grid = document.getElementById('discovery-grid');
  const loadMoreBtn = document.getElementById('discovery-load-more');
  if (!grid) return;

  let filtered = [...COMPANIES];

  // Filter by search
  const searchVal = document.getElementById('discovery-search')?.value?.toLowerCase() || '';
  if (searchVal) {
    filtered = filtered.filter(c =>
      c.name.toLowerCase().includes(searchVal) ||
      c.description?.toLowerCase().includes(searchVal) ||
      c.founder?.toLowerCase().includes(searchVal) ||
      c.sector?.toLowerCase().includes(searchVal)
    );
  }

  // Filter by sector
  const sectorVal = document.getElementById('discovery-sector-filter')?.value || 'all';
  if (sectorVal !== 'all') {
    filtered = filtered.filter(c => c.sector === sectorVal);
  }

  // Filter by stage
  const stageVal = document.getElementById('discovery-stage-filter')?.value || 'all';
  if (stageVal !== 'all') {
    filtered = filtered.filter(c => c.fundingStage === stageVal);
  }

  // Sort
  const sortVal = document.getElementById('discovery-sort')?.value || 'score';
  if (sortVal === 'score') {
    filtered.sort((a, b) => {
      const scoreA = getInnovatorScore(a.name)?.composite || getAverageScore(a.scores) * 100 || 0;
      const scoreB = getInnovatorScore(b.name)?.composite || getAverageScore(b.scores) * 100 || 0;
      return scoreB - scoreA;
    });
  } else if (sortVal === 'name') {
    filtered.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortVal === 'recent') {
    filtered.sort((a, b) => {
      const dateA = a.addedDate ? new Date(a.addedDate) : new Date(0);
      const dateB = b.addedDate ? new Date(b.addedDate) : new Date(0);
      return dateB - dateA;
    });
  }

  // Limit
  const displayCompanies = filtered.slice(0, discoveryViewLimit);

  // Render
  grid.innerHTML = displayCompanies.map(c => renderCompanyCardHTML(c)).join('');

  // Show/hide load more button
  if (loadMoreBtn) {
    loadMoreBtn.style.display = filtered.length > discoveryViewLimit ? 'inline-block' : 'none';
  }
}

function switchDiscoveryTab(view) {
  const tab = document.querySelector(`.discovery-tab[data-view="${view}"]`);
  if (tab) tab.click();
}

function getGovBadge(companyName) {
  const nl = companyName.toLowerCase();
  let hasGov = false;
  let badges = [];

  if (typeof GOV_CONTRACTS_AUTO !== 'undefined' && GOV_CONTRACTS_AUTO.some(g => g.company && nl.includes(g.company.toLowerCase()))) {
    badges.push('🏛️');
    hasGov = true;
  }
  if (typeof ARPA_E_PROJECTS_AUTO !== 'undefined' && ARPA_E_PROJECTS_AUTO.some(p => {
    const org = (p.organization || '').toLowerCase();
    return org.includes(nl) || nl.includes(org.split(',')[0].split(' inc')[0].split(' llc')[0].trim());
  })) {
    if (!badges.includes('⚡')) badges.push('⚡');
    hasGov = true;
  }
  if (typeof NIH_GRANTS_AUTO !== 'undefined' && NIH_GRANTS_AUTO.some(g => {
    const org = (g.organization || '').toLowerCase();
    return org.includes(nl) || nl.includes(org.split(',')[0].trim());
  })) {
    badges.push('🧬');
    hasGov = true;
  }
  if (typeof SBIR_AWARDS_AUTO !== 'undefined' && SBIR_AWARDS_AUTO.some(a => {
    const firm = (a.firm || '').toLowerCase();
    return firm.includes(nl) || nl.includes(firm.split(',')[0].split(' inc')[0].split(' llc')[0].trim());
  })) {
    badges.push('🔬');
    hasGov = true;
  }

  if (!hasGov) return '';
  return `<span class="card-gov-badge" title="Government funded" style="font-size:11px;padding:2px 6px;border-radius:4px;background:rgba(34,197,94,0.12);color:#22c55e;font-weight:600;white-space:nowrap;">${badges.join('')} Gov</span>`;
}

function renderCompanyCardHTML(company) {
  const sectorInfo = SECTORS[company.sector] || { color: '#6b7280', icon: '' };

  // All cards fully visible — no auth gating while site is pre-launch
  const saved = isBookmarked(company.name);
  const score = getInnovatorScore(company.name);
  let scoreDisplay = '';
  if (score && score.composite) {
    const delta = getScoreDelta(company.name);
    const deltaBadge = delta ? `<span class="score-delta ${delta > 0 ? 'delta-up' : 'delta-down'}">${delta > 0 ? '\u25B2' : '\u25BC'} ${Math.abs(delta).toFixed(0)}</span>` : '';
    scoreDisplay = `<span class="card-score elite">${score.composite.toFixed(0)}</span>${deltaBadge}`;
  } else if (company.scores) {
    const badge = renderScoreBadge(company.scores);
    if (badge) scoreDisplay = badge;
  }

  const govBadge = getGovBadge(company.name);

  const isFeatured = company.scores && company.scores.composite >= 80;

  // Community upvote widget — hidden until votes.js + the Supabase migration
  // are live, at which point every card gets a vote count and toggle.
  const voteCount = (typeof TILVotes !== 'undefined') ? TILVotes.getCount(company.name) : 0;
  const hasVoted  = (typeof TILVotes !== 'undefined') ? TILVotes.hasVoted(company.name) : false;
  const voteSafeName = company.name.replace(/'/g, "\\'");
  const upvoteBtn = (typeof TILVotes !== 'undefined') ? `
        <button class="upvote-btn ${hasVoted ? 'voted' : ''}" data-upvote="${escapeAttr(company.name)}"
                onclick="event.stopPropagation(); handleUpvoteClick('${voteSafeName}', this);"
                title="${hasVoted ? 'Remove your upvote' : 'Upvote this company'}">
          <span class="upvote-icon">${hasVoted ? '🔥' : '△'}</span>
          <span class="upvote-count" data-count-for="${escapeAttr(company.name)}">${voteCount}</span>
        </button>` : '';

  return `
    <div class="company-card card-glass${isFeatured ? ' card-featured' : ''} reveal-up" data-name="${company.name}" onclick="openCompanyModal('${company.name.replace(/'/g, "\\'")}')">
      <div class="card-header">
        <div class="card-sector-badge" style="background:${sectorInfo.color}15; color:${sectorInfo.color}; border-color:${sectorInfo.color}30;">
          ${sectorInfo.icon} ${company.sector}
        </div>
        <div class="card-header-actions">
          ${upvoteBtn}
          <button class="bookmark-btn ${saved ? 'saved' : ''}" onclick="event.stopPropagation(); toggleBookmark('${company.name.replace(/'/g, "\\'")}')" title="${saved ? 'Remove from watchlist' : 'Add to watchlist'}">
            ${saved ? '★' : '☆'}
          </button>
        </div>
      </div>
      <h3 class="card-title">${company.name}${renderStatusChip(company)}</h3>
      ${company.founder ? `<p class="card-founder">${company.founder}</p>` : ''}
      <p class="card-description">${company.description.substring(0, 100)}...</p>
      <div class="card-meta">
        <span class="card-location">${company.location}</span>
        ${company.fundingStage ? `<span class="card-stage">${company.fundingStage}</span>` : ''}
      </div>
      <div class="card-footer">
        ${renderSignalBadge(company.signal)}
        ${govBadge}
        ${scoreDisplay}
        <a href="company.html?slug=${companyToSlug(company.name)}" class="card-profile-link" onclick="event.stopPropagation()" title="View full company profile">Profile &rarr;</a>
      </div>
    </div>
  `;
}

// ─── COMMUNITY UPVOTES — shared handler ───
// Called from inline onclick on every upvote button. Toggles the vote and
// updates every card/modal showing this company's count live.
async function handleUpvoteClick(companyName, buttonEl) {
  if (typeof TILVotes === 'undefined') return;
  // Not logged in? Module opens auth modal; we just short-circuit UI flash.
  if (typeof TILAuth !== 'undefined' && !TILAuth.isLoggedIn()) {
    TILVotes.toggle(companyName); // will open auth modal via the module
    return;
  }
  // Visual feedback before network returns
  buttonEl.classList.add('upvoting');
  const result = await TILVotes.toggle(companyName);
  buttonEl.classList.remove('upvoting');
  // Update every rendered instance of this company's count/voted state
  document.querySelectorAll(`[data-upvote="${CSS.escape(companyName)}"]`).forEach(btn => {
    btn.classList.toggle('voted', !!result.voted);
    const icon = btn.querySelector('.upvote-icon');
    if (icon) icon.textContent = result.voted ? '🔥' : '△';
    const title = result.voted ? 'Remove your upvote' : 'Upvote this company';
    btn.setAttribute('title', title);
  });
  document.querySelectorAll(`[data-count-for="${CSS.escape(companyName)}"]`).forEach(el => {
    el.textContent = result.count;
  });
}

// ─── FILTERS ───
function initFilters() {
  // Sector chips
  const chipContainer = document.getElementById('filter-chips');
  const sectors = Object.keys(SECTORS);

  sectors.forEach(sector => {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.dataset.sector = sector;
    chip.textContent = sector;
    chipContainer.appendChild(chip);
  });

  chipContainer.addEventListener('click', (e) => {
    if (!e.target.classList.contains('chip')) return;

    chipContainer.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    e.target.classList.add('active');

    // Sync dropdown
    const sectorFilter = document.getElementById('sector-filter');
    sectorFilter.value = e.target.dataset.sector;

    syncSubsectorFilter();
    applyFilters();
  });

  // Sector dropdown
  const sectorFilter = document.getElementById('sector-filter');
  sectors.forEach(sector => {
    const opt = document.createElement('option');
    opt.value = sector;
    opt.textContent = sector;
    sectorFilter.appendChild(opt);
  });

  sectorFilter.addEventListener('change', () => {
    // Sync chips
    const chipContainer = document.getElementById('filter-chips');
    chipContainer.querySelectorAll('.chip').forEach(c => {
      c.classList.toggle('active', c.dataset.sector === sectorFilter.value);
    });
    syncSubsectorFilter();
    applyFilters();
  });

  // Vertical (subsector) dropdown — dependent on the sector selection.
  // Appears only when the chosen sector has named verticals; picking a new
  // sector resets it, so a stale vertical can never silently filter.
  function syncSubsectorFilter() {
    const subEl = document.getElementById('subsector-filter');
    if (!subEl) return;
    const sector = sectorFilter.value;
    const vocab = (typeof SUBSECTORS !== 'undefined' && SUBSECTORS[sector]) || [];
    const named = vocab.filter(s => s !== 'General');
    subEl.innerHTML = '<option value="all">All Verticals</option>';
    if (sector === 'all' || named.length === 0) {
      subEl.style.display = 'none';
      return;
    }
    vocab.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      subEl.appendChild(opt);
    });
    subEl.style.display = '';
  }
  document.getElementById('subsector-filter')?.addEventListener('change', applyFilters);

  // Country dropdown
  const countryFilter = document.getElementById('country-filter');
  const countriesSet = new Set(COMPANIES.map(c => getCountry(c.state, c.location)));
  const countriesSorted = [...countriesSet].sort();
  countriesSorted.forEach(country => {
    const opt = document.createElement('option');
    opt.value = country;
    opt.textContent = country;
    countryFilter.appendChild(opt);
  });
  countryFilter.addEventListener('change', () => {
    updateStateFilterVisibility();
    applyFilters();
  });

  // State dropdown (US only)
  const stateFilter = document.getElementById('state-filter');
  const usStatesInData = new Set();
  COMPANIES.forEach(c => {
    if (US_STATES.has(c.state) && getCountry(c.state, c.location) === 'United States') {
      usStatesInData.add(c.state);
    }
  });
  const sortedStates = [...usStatesInData].sort((a, b) =>
    (STATE_NAMES[a] || a).localeCompare(STATE_NAMES[b] || b)
  );
  sortedStates.forEach(code => {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = STATE_NAMES[code] || code;
    stateFilter.appendChild(opt);
  });
  stateFilter.addEventListener('change', applyFilters);
  updateStateFilterVisibility();

  // Stage dropdown
  const stageFilter = document.getElementById('stage-filter');
  const stages = [...new Set(COMPANIES.map(c => c.fundingStage).filter(Boolean))].sort();
  stages.forEach(stage => {
    const opt = document.createElement('option');
    opt.value = stage;
    opt.textContent = stage;
    stageFilter.appendChild(opt);
  });
  stageFilter.addEventListener('change', applyFilters);

  // City filter — dynamically built from company locations.
  // FIX 2026-04: use the FULL location string as the key (e.g.
  // "Cambridge, MA" vs "Cambridge, UK") so same-name cities in
  // different regions stay distinct. Previously stripped to first
  // token which collapsed Cambridge MA + Cambridge UK into one entry.
  const cityFilter = document.getElementById('city-filter');
  if (cityFilter) {
    const cityCount = {};
    COMPANIES.forEach(c => {
      if (c.location) {
        const cityKey = c.location.trim();
        if (cityKey) cityCount[cityKey] = (cityCount[cityKey] || 0) + 1;
      }
    });
    const citiesSorted = Object.entries(cityCount)
      .sort((a, b) => b[1] - a[1]); // sort by count descending
    citiesSorted.forEach(([cityKey, count]) => {
      const opt = document.createElement('option');
      opt.value = cityKey;
      opt.textContent = `${cityKey} (${count})`;
      cityFilter.appendChild(opt);
    });
    cityFilter.addEventListener('change', applyFilters);
  }

  // Special filter
  const specialFilter = document.getElementById('special-filter');
  if (specialFilter) {
    specialFilter.addEventListener('change', applyFilters);
  }

  // 'Backed by' investor filter — mirrors the special-filters pattern.
  // The select is injected at runtime (index.html markup untouched) and its
  // options come from the shared investor index in investor-graph.js.
  initBackedByFilter();

  // Sort dropdown
  document.getElementById('sort-filter').addEventListener('change', applyFilters);
}

// ─── 'BACKED BY' INVESTOR FILTER ───
// Injects a top-40-investors dropdown next to #special-filter. Investor
// normalization/merging lives in investor-graph.js (also powers the
// investors.html directory); it is lazy-loaded here so both pages share one
// canonical index instead of drifting copies.
function initBackedByFilter() {
  const specialEl = document.getElementById('special-filter');
  if (!specialEl || document.getElementById('backed-filter')) return;

  const buildSelect = () => {
    if (!window.INVESTOR_LIST || document.getElementById('backed-filter')) return;
    const sel = document.createElement('select');
    sel.id = 'backed-filter';
    sel.className = 'filter-select';
    const def = document.createElement('option');
    def.value = 'all';
    def.textContent = '💼 Backed by…';
    sel.appendChild(def);
    window.INVESTOR_LIST.slice(0, 40).forEach(inv => {
      const opt = document.createElement('option');
      opt.value = inv.key;
      opt.textContent = `${inv.name} (${inv.count})`;
      sel.appendChild(opt);
    });
    specialEl.insertAdjacentElement('afterend', sel);
    sel.addEventListener('change', applyFilters);
  };

  if (window.INVESTOR_LIST) { buildSelect(); return; }
  const script = document.createElement('script');
  script.src = 'investor-graph.js?v=20260807';
  script.onload = buildSelect;
  document.head.appendChild(script);
}

// Shared predicate: does this company have the selected canonical investor?
function matchesBackedFilter(company, backedKey) {
  if (!backedKey || backedKey === 'all') return true;
  if (!window.INVESTOR_INDEX) return true;
  const inv = window.INVESTOR_INDEX.get(backedKey);
  return inv ? inv.companySet.has(company.name) : false;
}

function applyFilters() {
  // Safe element access with null checks
  const sectorEl = document.getElementById('sector-filter');
  const countryEl = document.getElementById('country-filter');
  const stateEl = document.getElementById('state-filter');
  const stageEl = document.getElementById('stage-filter');
  const cityEl = document.getElementById('city-filter');
  const specialEl = document.getElementById('special-filter');
  const backedEl = document.getElementById('backed-filter');
  const sortEl = document.getElementById('sort-filter');
  const searchEl = document.getElementById('search-input');

  const sector = sectorEl?.value || 'all';
  const country = countryEl?.value || 'all';
  const stateCode = stateEl?.value || 'all';
  const stage = stageEl?.value || 'all';
  const city = cityEl?.value || 'all';
  const special = specialEl?.value || 'all';
  const backed = backedEl?.value || 'all';
  const sortBy = sortEl?.value || 'name';
  const searchTerm = (searchEl?.value || '').toLowerCase();

  const subsectorEl = document.getElementById('subsector-filter');
  const subsector = subsectorEl?.value || 'all';

  let filtered = COMPANIES || [];

  if (sector && sector !== 'all') {
    filtered = filtered.filter(c => c.sector === sector);
    if (subsector !== 'all') {
      filtered = filtered.filter(c => (c.subsector || 'General') === subsector);
    }
  }

  if (country && country !== 'all') {
    filtered = filtered.filter(c => getCountry(c.state, c.location) === country);
  }

  if (stateCode && stateCode !== 'all') {
    filtered = filtered.filter(c =>
      c.state === stateCode && getCountry(c.state, c.location) === 'United States'
    );
  }

  if (stage && stage !== 'all') {
    filtered = filtered.filter(c => c.fundingStage === stage);
  }

  // City filter — match on full location string so same-name cities in
  // different regions (e.g. Cambridge MA vs Cambridge UK) stay distinct.
  if (city && city !== 'all') {
    filtered = filtered.filter(c => {
      if (!c.location) return false;
      return c.location.trim() === city;
    });
  }

  // Special filters
  if (special && special !== 'all') {
    if (special === 'innovator50') {
      // Filter for Innovator 50 companies
      const innovator50Names = (typeof INNOVATOR_50 !== 'undefined' ? INNOVATOR_50 : []).map(i => i.company || i.name);
      filtered = filtered.filter(c => innovator50Names.includes(c.name));
    } else if (special === 'govContracts') {
      // Filter for companies with government contracts (alias-resolved names)
      const govCompanyNames = getGovContractCompanySet();
      filtered = filtered.filter(c => govCompanyNames.has(c.name));
    } else if (special === 'recentFunding') {
      // Filter for companies with recent funding (has recentEvent with funding)
      filtered = filtered.filter(c => c.recentEvent && c.recentEvent.type === 'funding');
    } else if (special === 'spacexAlumni') {
      // Companies with a founder who worked at SpaceX (curated list in data.js)
      const spacexAlumni = getFounderNetworkSet('SpaceX Mafia');
      filtered = filtered.filter(c => spacexAlumni.has(c.name));
    }
  }

  // 'Backed by' investor filter (canonical index from investor-graph.js)
  if (backed && backed !== 'all') {
    filtered = filtered.filter(c => matchesBackedFilter(c, backed));
  }

  if (searchTerm) {
    // Smart-search filter parsing: extract `field:value` pairs and apply
    // them as structured filters; remaining text falls through to fuzzy.
    // (Same parser as performGlobalSearch — see parseSmartFilters.)
    const { filters: smartFilters, residualText } = parseSmartFilters(searchTerm);
    const fuzzy = (residualText || '').trim().toLowerCase();

    if (Object.keys(smartFilters).length > 0) {
      filtered = filtered.filter(c => {
        if (smartFilters.sector && !(c.sector || '').toLowerCase().includes(smartFilters.sector.toLowerCase())) return false;
        if (smartFilters.founder && !(c.founder || '').toLowerCase().includes(smartFilters.founder.toLowerCase())) return false;
        if (smartFilters.location && !(c.location || '').toLowerCase().includes(smartFilters.location.toLowerCase())) return false;
        if (smartFilters.thesis && !(c.thesisCluster || '').toLowerCase().includes(smartFilters.thesis.toLowerCase())) return false;
        if (smartFilters.stage) {
          const stageQ = smartFilters.stage.toLowerCase().replace(/-/g, ' ');
          if (!(c.fundingStage || '').toLowerCase().includes(stageQ)) return false;
        }
        if (smartFilters.raised) {
          const crit = parseNumCriterion(smartFilters.raised);
          const num = moneyToNumber(c.totalRaised);
          if (crit && !matchesNumCriterion(num, crit)) return false;
        }
        if (smartFilters.founded) {
          const crit = parseNumCriterion(smartFilters.founded);
          if (crit && !matchesNumCriterion(c.founded, crit)) return false;
        }
        return true;
      });
    }

    if (fuzzy) {
      filtered = filtered.filter(c =>
        c.name.toLowerCase().includes(fuzzy) ||
        (c.description && c.description.toLowerCase().includes(fuzzy)) ||
        (c.founder && c.founder.toLowerCase().includes(fuzzy)) ||
        (c.location && c.location.toLowerCase().includes(fuzzy)) ||
        (c.sector && c.sector.toLowerCase().includes(fuzzy)) ||
        (c.tags && c.tags.some(t => t.toLowerCase().includes(fuzzy))) ||
        getCountry(c.state, c.location).toLowerCase().includes(fuzzy)
      );
    }
  }

  // Sort
  filtered = [...filtered];
  if (sortBy === 'name') {
    filtered.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortBy === 'name-desc') {
    filtered.sort((a, b) => b.name.localeCompare(a.name));
  } else if (sortBy === 'sector') {
    filtered.sort((a, b) => a.sector.localeCompare(b.sector) || a.name.localeCompare(b.name));
  } else if (sortBy === 'saved') {
    filtered.sort((a, b) => {
      const aS = isBookmarked(a.name) ? 0 : 1;
      const bS = isBookmarked(b.name) ? 0 : 1;
      return aS - bS || a.name.localeCompare(b.name);
    });
  } else if (sortBy === 'signal') {
    filtered.sort((a, b) => {
      const aP = a.signal ? (SIGNAL_PRIORITY[a.signal] ?? 99) : 99;
      const bP = b.signal ? (SIGNAL_PRIORITY[b.signal] ?? 99) : 99;
      return aP - bP || a.name.localeCompare(b.name);
    });
  } else if (sortBy === 'score') {
    filtered.sort((a, b) => {
      const avg = s => {
        if (!s) return 0;
        const vals = [s.team, s.traction, s.techMoat, s.market, s.momentum].filter(v => v != null);
        return vals.length ? vals.reduce((sum, v) => sum + v, 0) / vals.length : 0;
      };
      return avg(b.scores) - avg(a.scores) || a.name.localeCompare(b.name);
    });
  } else if (sortBy === 'recent') {
    filtered.sort((a, b) => {
      const dA = a.recentEvent ? a.recentEvent.date : '0000-00';
      const dB = b.recentEvent ? b.recentEvent.date : '0000-00';
      return dB.localeCompare(dA) || a.name.localeCompare(b.name);
    });
  } else if (sortBy === 'community') {
    // Community picks — sorted by upvote count desc, alpha tiebreak
    filtered.sort((a, b) => {
      const ca = (typeof TILVotes !== 'undefined') ? TILVotes.getCount(a.name) : 0;
      const cb = (typeof TILVotes !== 'undefined') ? TILVotes.getCount(b.name) : 0;
      return cb - ca || a.name.localeCompare(b.name);
    });
  }

  renderCompanies(filtered);
  updateResultsCount(filtered.length);

  // Update URL with filter state
  const url = new URL(window.location);
  if (sector && sector !== 'all') url.searchParams.set('sector', sector);
  else url.searchParams.delete('sector');
  if (country && country !== 'all') url.searchParams.set('country', country);
  else url.searchParams.delete('country');
  if (stateCode && stateCode !== 'all') url.searchParams.set('state', stateCode);
  else url.searchParams.delete('state');
  if (special && special !== 'all') url.searchParams.set('special', special);
  else url.searchParams.delete('special');
  if (searchTerm) url.searchParams.set('q', searchTerm);
  else url.searchParams.delete('q');
  url.searchParams.delete('company');
  window.history.replaceState({}, '', url);

  const noResults = document.getElementById('no-results');
  if (noResults) {
    noResults.style.display = filtered.length === 0 ? 'block' : 'none';
  }
}

function updateResultsCount(count) {
  const el = document.getElementById('results-count');
  if (el) {
    el.textContent = `Showing ${count} ${count === 1 ? 'company' : 'companies'}`;
  }
}

function updateStateFilterVisibility() {
  const countryFilter = document.getElementById('country-filter');
  const stateFilterContainer = document.getElementById('state-filter-container');
  const stateFilter = document.getElementById('state-filter');
  const selectedCountry = countryFilter?.value;

  if (stateFilterContainer) {
    if (selectedCountry === 'all' || selectedCountry === 'United States') {
      stateFilterContainer.style.display = 'block';
    } else {
      stateFilterContainer.style.display = 'none';
      if (stateFilter) stateFilter.value = 'all';
    }
  }
}

// ─── SEARCH ───
function initSearch() {
  const input = document.getElementById('search-input');
  if (!input) return;
  let debounce;

  input.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      applyFilters();
    }, 200);
  });

  // Toggle the smart-search syntax help panel
  const toggleBtn = document.getElementById('search-syntax-toggle');
  const helpPanel = document.getElementById('search-syntax-help');
  if (toggleBtn && helpPanel) {
    toggleBtn.addEventListener('click', () => {
      helpPanel.hidden = !helpPanel.hidden;
      toggleBtn.style.color = helpPanel.hidden ? 'var(--text-muted)' : 'var(--color-primary)';
    });
  }

  // Initialize global search in header
  initGlobalSearch();
}

// ─── GLOBAL SEARCH (Header Search Bar) ───
function initGlobalSearch() {
  const searchInput = document.getElementById('global-search');
  const dropdown = document.getElementById('search-results-dropdown');

  if (!searchInput) return;

  let debounceTimer;

  // Show search results as user types
  searchInput.addEventListener('input', (e) => {
    clearTimeout(debounceTimer);
    const query = e.target.value.trim().toLowerCase();

    if (query.length < 2) {
      if (dropdown) dropdown.classList.remove('active');
      return;
    }

    debounceTimer = setTimeout(() => {
      const results = performGlobalSearch(query);
      renderSearchResults(results, dropdown);
    }, 150);
  });

  // Handle Enter key - execute search
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && searchInput.value.trim()) {
      e.preventDefault();
      const query = searchInput.value.trim();

      // Scroll to first result or company section
      const results = performGlobalSearch(query.toLowerCase());
      if (results.companies.length > 0) {
        openCompanyModal(results.companies[0].name);
        searchInput.value = '';
        if (dropdown) dropdown.classList.remove('active');
      }
    } else if (e.key === 'Escape') {
      if (dropdown) dropdown.classList.remove('active');
      searchInput.blur();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      // Navigate dropdown results
      if (dropdown && dropdown.classList.contains('active')) {
        e.preventDefault();
        const items = dropdown.querySelectorAll('.search-result-item');
        const activeItem = dropdown.querySelector('.search-result-item.active');
        let activeIndex = Array.from(items).indexOf(activeItem);

        if (e.key === 'ArrowDown' && activeIndex < items.length - 1) {
          items[activeIndex]?.classList.remove('active');
          items[activeIndex + 1]?.classList.add('active');
        } else if (e.key === 'ArrowUp' && activeIndex > 0) {
          items[activeIndex]?.classList.remove('active');
          items[activeIndex - 1]?.classList.add('active');
        }
      }
    }
  });

  // Close dropdown on click outside
  document.addEventListener('click', (e) => {
    if (dropdown && !searchInput.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.classList.remove('active');
    }
  });
}

// ─── FUZZY SCORING ───
function fuzzyScore(query, text) {
  if (!text) return 0;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (t === q) return 100;
  if (t.startsWith(q)) return 90;
  if (t.includes(q)) return 70;
  // Check if all query chars appear in order
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++;
  }
  return qi === q.length ? 50 : 0;
}

// Parse smart-search filter syntax from a query string.
// Returns { filters: {field: criterion}, residualText: <plain words for fuzzy> }
//
// Supported syntax:
//   sector:defense              exact field match (case-insensitive contains)
//   founder:"Palmer Luckey"     quoted phrase match
//   raised:>50M raised:<=2B     numeric comparison on totalRaised (with B/M/K)
//   founded:2022 founded:>=2020 numeric comparison on founded year
//   stage:Series-B              fundingStage match
//   thesis:fusion               thesisCluster match
//
// Anything not matching the filter pattern stays as residual fuzzy-match text.
function parseSmartFilters(rawQuery) {
  const filters = {};
  const residual = [];
  // Match `field:value` or `field:"quoted value"` or `field:>10M`
  const pattern = /(\w+):(?:"([^"]+)"|(\S+))/g;
  let lastIdx = 0;
  let m;
  while ((m = pattern.exec(rawQuery)) !== null) {
    // Capture any text before this match as residual
    if (m.index > lastIdx) {
      const before = rawQuery.slice(lastIdx, m.index).trim();
      if (before) residual.push(before);
    }
    const field = m[1].toLowerCase();
    const value = m[2] || m[3];
    filters[field] = filters[field] ? filters[field] + ' ' + value : value;
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < rawQuery.length) {
    const after = rawQuery.slice(lastIdx).trim();
    if (after) residual.push(after);
  }
  return { filters, residualText: residual.join(' ') };
}

// Parse a numeric criterion like ">50M", "<=2B", "2022", "<2020"
// Returns { op: '>=|<=|>|<|=', val: number } or null
function parseNumCriterion(str) {
  if (!str) return null;
  const m = /^(>=|<=|>|<|=)?\s*(\d+(?:\.\d+)?)([KMBT]?)$/i.exec(str.trim());
  if (!m) return null;
  let val = parseFloat(m[2]);
  const suffix = (m[3] || '').toUpperCase();
  if (suffix === 'K') val *= 1e3;
  else if (suffix === 'M') val *= 1e6;
  else if (suffix === 'B') val *= 1e9;
  else if (suffix === 'T') val *= 1e12;
  return { op: m[1] || '=', val };
}

// Normalize a money string like "$2.5B+" or "$50M" to a number.
function moneyToNumber(s) {
  if (!s) return null;
  const m = /^[~$]?\s*(\d+(?:\.\d+)?)\s*([KMBT]?)/i.exec(String(s).replace(/,/g, ''));
  if (!m) return null;
  let val = parseFloat(m[1]);
  const suffix = (m[2] || '').toUpperCase();
  if (suffix === 'K') val *= 1e3;
  else if (suffix === 'M') val *= 1e6;
  else if (suffix === 'B') val *= 1e9;
  else if (suffix === 'T') val *= 1e12;
  return val;
}

// Apply a parsed numeric criterion to a value.
function matchesNumCriterion(value, criterion) {
  if (criterion == null || value == null) return true;
  switch (criterion.op) {
    case '>':  return value >  criterion.val;
    case '<':  return value <  criterion.val;
    case '>=': return value >= criterion.val;
    case '<=': return value <= criterion.val;
    case '=': default: return Math.abs(value - criterion.val) / Math.max(1, criterion.val) < 0.05;
  }
}

function performGlobalSearch(query) {
  const results = { companies: [], sectors: [], investors: [], totalCompanyMatches: 0 };
  const maxResults = 10;

  // Smart filter parsing — extract `field:value` pairs from the query
  const { filters, residualText } = parseSmartFilters(query);
  const fuzzyText = residualText || query;
  const hasFilters = Object.keys(filters).length > 0;

  // Search companies with fuzzy matching across extended fields
  if (typeof COMPANIES !== 'undefined') {
    // Pre-filter by structured criteria
    let pool = COMPANIES;
    if (hasFilters) {
      pool = pool.filter(c => {
        if (filters.sector && !(c.sector || '').toLowerCase().includes(filters.sector.toLowerCase())) return false;
        if (filters.founder && !(c.founder || '').toLowerCase().includes(filters.founder.toLowerCase())) return false;
        if (filters.location && !(c.location || '').toLowerCase().includes(filters.location.toLowerCase())) return false;
        if (filters.thesis && !(c.thesisCluster || '').toLowerCase().includes(filters.thesis.toLowerCase())) return false;
        if (filters.stage) {
          const stageQuery = filters.stage.toLowerCase().replace(/-/g, ' ');
          if (!(c.fundingStage || '').toLowerCase().includes(stageQuery)) return false;
        }
        if (filters.raised) {
          const crit = parseNumCriterion(filters.raised);
          const num = moneyToNumber(c.totalRaised);
          if (crit && !matchesNumCriterion(num, crit)) return false;
        }
        if (filters.founded) {
          const crit = parseNumCriterion(filters.founded);
          if (crit && !matchesNumCriterion(c.founded, crit)) return false;
        }
        return true;
      });
    }

    const scored = pool.map(c => {
      const fields = {
        name: c.name || '',
        sector: c.sector || '',
        location: c.location || '',
        founder: c.founder || '',
        description: c.description || '',
        tags: (c.tags || []).join(' '),
        thesisCluster: c.thesisCluster || ''
      };
      // If we have filters but no fuzzy text, accept all in pool with neutral score
      if (hasFilters && !fuzzyText.trim()) {
        return { company: c, score: 1, matchedField: 'filter' };
      }
      // Score each field and track best match
      let bestScore = 0;
      let matchedField = '';
      for (const [fieldName, fieldValue] of Object.entries(fields)) {
        const score = fuzzyScore(fuzzyText, fieldValue);
        if (score > bestScore) {
          bestScore = score;
          matchedField = fieldName;
        }
      }
      return { company: c, score: bestScore, matchedField };
    }).filter(m => m.score > 0).sort((a, b) => b.score - a.score);

    results.totalCompanyMatches = scored.length;
    const companyMatches = scored.slice(0, maxResults);

    const fieldLabels = {
      name: 'Name', sector: 'Sector', location: 'Location',
      founder: 'Founder', description: 'Description',
      tags: 'Tags', thesisCluster: 'Thesis'
    };

    results.companies = companyMatches.map(m => ({
      type: 'company',
      name: m.company.name,
      meta: m.company.sector,
      icon: SECTORS[m.company.sector]?.icon || '\uD83C\uDFE2',
      matchedField: fieldLabels[m.matchedField] || '',
      action: () => openCompanyModal(m.company.name)
    }));
  }

  // Search sectors
  if (typeof SECTORS !== 'undefined') {
    const sectorMatches = Object.entries(SECTORS).filter(([name, info]) => {
      const searchStr = `${name} ${info.description || ''}`.toLowerCase();
      return searchStr.includes(query);
    }).slice(0, 3);

    results.sectors = sectorMatches.map(([name, info]) => ({
      type: 'sector',
      name: name,
      meta: `${COMPANIES.filter(c => c.sector === name).length} companies`,
      icon: info.icon || '\uD83D\uDCCA',
      action: () => {
        document.getElementById('sector-filter').value = name;
        applyFilters();
        document.getElementById('companies').scrollIntoView({ behavior: 'smooth' });
      }
    }));
  }

  // Search investors/VCs
  if (typeof VC_FIRMS !== 'undefined') {
    const vcMatches = VC_FIRMS.filter(v => {
      const searchStr = `${v.name} ${v.shortName || ''} ${v.thesis || ''}`.toLowerCase();
      return searchStr.includes(query);
    }).slice(0, 3);

    results.investors = vcMatches.map(v => ({
      type: 'investor',
      name: v.shortName || v.name,
      meta: v.focusSectors?.slice(0, 2).join(', ') || 'Investor',
      icon: '\uD83D\uDCB0',
      action: () => {
        window.location.href = 'investors.html';
      }
    }));
  }

  return results;
}

function renderSearchResults(results, dropdown) {
  const allResults = [...results.companies, ...results.sectors, ...results.investors];

  if (allResults.length === 0) {
    dropdown.innerHTML = '<div class="search-no-results">No results found</div>';
    dropdown.classList.add('active');
    return;
  }

  let html = '';

  if (results.companies.length > 0) {
    html += '<div class="search-results-section"><div class="search-section-title">Companies</div>';
    results.companies.forEach((r, i) => {
      const matchTag = r.matchedField && r.matchedField !== 'Name' ? `<span class="search-match-field">matched: ${r.matchedField}</span>` : '';
      html += `
        <div class="search-result-item ${i === 0 ? 'active' : ''}" data-index="${i}">
          <div class="search-result-icon">${r.icon}</div>
          <div class="search-result-content">
            <div class="search-result-name">${r.name}</div>
            <div class="search-result-meta">${r.meta} ${matchTag}</div>
          </div>
          <span class="search-result-type">Company</span>
        </div>
      `;
    });
    // Show "View all" link if there are more results
    if (results.totalCompanyMatches > results.companies.length) {
      html += `<div class="search-view-all" data-action="view-all">View all ${results.totalCompanyMatches} results</div>`;
    }
    html += '</div>';
  }

  if (results.sectors.length > 0) {
    html += '<div class="search-results-section"><div class="search-section-title">Sectors</div>';
    results.sectors.forEach(r => {
      html += `
        <div class="search-result-item">
          <div class="search-result-icon">${r.icon}</div>
          <div class="search-result-content">
            <div class="search-result-name">${r.name}</div>
            <div class="search-result-meta">${r.meta}</div>
          </div>
          <span class="search-result-type" style="background: rgba(96, 165, 250, 0.15); color: #60a5fa;">Sector</span>
        </div>
      `;
    });
    html += '</div>';
  }

  if (results.investors.length > 0) {
    html += '<div class="search-results-section"><div class="search-section-title">Investors</div>';
    results.investors.forEach(r => {
      html += `
        <div class="search-result-item">
          <div class="search-result-icon">${r.icon}</div>
          <div class="search-result-content">
            <div class="search-result-name">${r.name}</div>
            <div class="search-result-meta">${r.meta}</div>
          </div>
          <span class="search-result-type" style="background: rgba(34, 197, 94, 0.15); color: #22c55e;">Investor</span>
        </div>
      `;
    });
    html += '</div>';
  }

  dropdown.innerHTML = html;
  dropdown.classList.add('active');

  // Attach click handlers
  const items = dropdown.querySelectorAll('.search-result-item');
  const allResultsFlat = [...results.companies, ...results.sectors, ...results.investors];

  items.forEach((item, idx) => {
    item.addEventListener('click', () => {
      if (allResultsFlat[idx]?.action) {
        allResultsFlat[idx].action();
      }
      dropdown.classList.remove('active');
      document.getElementById('global-search').value = '';
    });
  });

  // "View all" link handler
  const viewAllLink = dropdown.querySelector('.search-view-all');
  if (viewAllLink) {
    viewAllLink.addEventListener('click', () => {
      const searchInput = document.getElementById('search-input');
      const globalSearch = document.getElementById('global-search');
      if (searchInput && globalSearch) {
        searchInput.value = globalSearch.value;
        searchInput.dispatchEvent(new Event('input'));
        document.getElementById('companies').scrollIntoView({ behavior: 'smooth' });
      }
      dropdown.classList.remove('active');
      globalSearch.value = '';
    });
  }
}

// ─── RENDER COMPANIES ───
const COMPANY_INITIAL_COUNT = 30;
const COMPANY_STEP_SIZE = 30;
let companyShownCount = COMPANY_INITIAL_COUNT;
let lastRenderedCompanies = null;

function renderCompanies(companies) {
  const grid = document.getElementById('company-grid');
  if (!grid) return;
  grid.innerHTML = '';

  // Reset paging when a new filter changes the underlying list
  if (lastRenderedCompanies !== companies) {
    companyShownCount = COMPANY_INITIAL_COUNT;
    lastRenderedCompanies = companies;
  }

  const total = companies.length;
  const visibleCompanies = companies.slice(0, companyShownCount);

  visibleCompanies.forEach((company, i) => {
    const sectorInfo = SECTORS[company.sector] || { color: '#6b7280', icon: '' };
    const saved = isBookmarked(company.name);
    const inCompare = compareList.includes(company.name);

    const card = document.createElement('div');
    const hasFeaturedScore = company.scores && company.scores.composite >= 80;
    card.className = 'company-card card-glass' + (hasFeaturedScore ? ' card-featured' : '') + ' reveal-up';
    card.style.animationDelay = `${i * 0.02}s`;

    const metaItems = [];
    if (company.fundingStage) metaItems.push(`<span class="meta-stage">${company.fundingStage}</span>`);
    if (company.totalRaised) metaItems.push(`<span class="meta-raised">${company.totalRaised}</span>`);
    if (company.valuation) metaItems.push(`<span class="meta-val">${company.valuation}</span>`);

    card.innerHTML = `
      <div class="card-header">
        <div class="card-sector-badge" style="background:${sectorInfo.color}12; color:${sectorInfo.color}; border: 1px solid ${sectorInfo.color}30;">
          ${sectorInfo.icon} ${company.sector}
        </div>
        <div class="card-actions-top">
          <button class="card-bookmark ${saved ? 'active' : ''}" onclick="event.stopPropagation(); toggleBookmark('${company.name.replace(/'/g, "\\'")}'); applyFilters();" title="Save">
            ${saved ? '★' : '☆'}
          </button>
          <button class="card-compare ${inCompare ? 'active' : ''}" onclick="event.stopPropagation(); toggleCompare('${company.name.replace(/'/g, "\\'")}');" title="Compare">
            ⇔
          </button>
        </div>
      </div>
      <h3 class="card-name">${company.name}</h3>
      ${(() => {
        const iscore = getInnovatorScore(company.name);
        const hasBadges = company.signal || company.scores || iscore;
        if (!hasBadges) return '';
        const iscoreBadge = iscore ? (() => {
          const tc = { elite: '#22c55e', strong: '#60a5fa', promising: '#f59e0b', early: '#6b7280' }[iscore.tier];
          return `<span class="iscore-card-badge" style="background:${tc}15; color:${tc}; border:1px solid ${tc}30;">${iscore.composite.toFixed(0)} IS\u2122</span>`;
        })() : '';
        const delta = getScoreDelta(company.name);
        const deltaBadge = delta ? `<span class="score-delta ${delta > 0 ? 'delta-up' : 'delta-down'}">${delta > 0 ? '\u25B2' : '\u25BC'} ${Math.abs(delta).toFixed(0)}</span>` : '';
        return `<div class="card-badges">${iscoreBadge}${deltaBadge}${renderSignalBadge(company.signal)}${renderScoreBadge(company.scores)}</div>`;
      })()}
      ${company.founder ? `<p class="card-founder">${company.founder}</p>` : ''}
      <p class="card-location">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
        ${company.location}
      </p>
      ${metaItems.length ? `<div class="card-meta">${metaItems.join('')}</div>` : ''}
      ${(() => {
        if (!company.ticker || typeof STOCK_PRICES === 'undefined' || !STOCK_PRICES[company.ticker]) return '';
        const sp = STOCK_PRICES[company.ticker];
        if (!sp || !sp.price) return '';
        const pct = parseFloat(sp.changePercent || 0);
        const dir = pct >= 0 ? 'up' : 'down';
        const sign = pct >= 0 ? '+' : '';
        return `<div class="card-stock-badge stock-${dir}"><span class="stock-ticker">${company.ticker}</span><span class="stock-price">$${Number(sp.price).toFixed(2)}</span><span class="stock-change ${dir}">${sign}${pct.toFixed(1)}%</span></div>`;
      })()}
      <p class="card-description">${company.description}</p>
      <div class="card-tags">
        ${(company.tags || []).slice(0, 3).map(t => `<span class="tag">${t}</span>`).join('')}
      </div>
      <div class="card-footer">
        ${company.rosLink ? `<a href="${company.rosLink}" target="_blank" rel="noopener" class="card-link" onclick="event.stopPropagation();">
          Read Coverage <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17l9.2-9.2M17 17V7H7"/></svg>
        </a>` : ''}
        ${getCompanyWebsite(company.name) ? `<a href="${getCompanyWebsite(company.name)}" target="_blank" rel="noopener" class="card-link card-link-website" onclick="event.stopPropagation();">
          Website <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
        </a>` : ''}
      </div>
    `;

    // Click card to open modal
    card.addEventListener('click', () => {
      openCompanyModal(company.name);
    });
    card.style.cursor = 'pointer';

    grid.appendChild(card);
  });

  // Pagination: Show more / show less button
  const remaining = total - companyShownCount;
  if (total > COMPANY_INITIAL_COUNT) {
    const actions = document.createElement('div');
    actions.className = 'paginated-list-actions';
    if (remaining > 0) {
      const nextBatch = Math.min(COMPANY_STEP_SIZE, remaining);
      actions.innerHTML = `<button class="show-more-btn" type="button" data-company-action="show-more">Show ${nextBatch} more companies <span class="show-more-count">(${remaining} remaining)</span></button>`;
    } else {
      actions.innerHTML = `<button class="show-more-btn show-less-btn" type="button" data-company-action="show-less">Show less</button>`;
    }
    grid.appendChild(actions);
    const btn = actions.querySelector('[data-company-action]');
    if (btn) {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('data-company-action') === 'show-more') {
          companyShownCount = Math.min(companyShownCount + COMPANY_STEP_SIZE, total);
        } else {
          companyShownCount = COMPANY_INITIAL_COUNT;
          grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        // Re-render with the same array reference — the guard inside
        // renderCompanies() compares by identity, so passing the cached
        // array preserves the new companyShownCount. (Previously this
        // code nulled out lastRenderedCompanies before the call, which
        // tripped the guard and reset the count back to 30 every click.)
        renderCompanies(lastRenderedCompanies);
      });
    }
  }

  // Re-initialize reveal animations for newly rendered cards
  if (typeof initRevealAnimations === 'function') initRevealAnimations();
}

// ─── RENDER SECTORS ───
function renderSectors() {
  const grid = document.getElementById('sectors-grid');
  if (!grid || typeof SECTORS === 'undefined') return;

  Object.entries(SECTORS).forEach(([name, info]) => {
    const count = COMPANIES.filter(c => c.sector === name).length;
    const card = document.createElement('div');
    card.className = 'sector-card';

    card.innerHTML = `
      <div class="sector-icon">${info.icon}</div>
      <h3>${name}</h3>
      <p>${info.description}</p>
      ${info.trend ? `<p style="font-size: 12px; color: var(--accent); margin-top: 8px; line-height: 1.5; font-style: italic;">${info.trend}</p>` : ''}
      <div class="sector-count">${count} ${count === 1 ? 'company' : 'companies'}</div>
    `;

    card.addEventListener('click', () => {
      document.getElementById('companies').scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => {
        document.getElementById('sector-filter').value = name;
        const chips = document.querySelectorAll('.chip');
        chips.forEach(c => {
          c.classList.remove('active');
          if (c.dataset.sector === name) c.classList.add('active');
        });
        applyFilters();
      }, 400);
    });

    grid.appendChild(card);
  });
}

// ─── MODAL INIT ───
function initModal() {
  const overlay = document.getElementById('modal-overlay');
  const closeBtn = document.getElementById('modal-close');

  closeBtn.addEventListener('click', () => {
    closeModal();
    // Remove company from URL
    const url = new URL(window.location);
    url.searchParams.delete('company');
    window.history.pushState({}, '', url);
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closeModal();
      const url = new URL(window.location);
      url.searchParams.delete('company');
      window.history.pushState({}, '', url);
    }
  });
}

// ─── COMPARE INIT ───
function initCompare() {
  document.getElementById('compare-btn').addEventListener('click', openCompareView);
  document.getElementById('compare-clear').addEventListener('click', () => {
    compareList = [];
    updateCompareBar();
    applyFilters();
  });
}

// ─── KEYBOARD NAVIGATION ───
function initKeyboard() {
  document.addEventListener('keydown', (e) => {
    // / to focus search
    if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
      const active = document.activeElement;
      if (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA') {
        e.preventDefault();
        document.getElementById('search-input')?.focus();  // absent on the homepage, where home.js focuses the hero search
      }
    }

    // Escape to close modal
    if (e.key === 'Escape') {
      const overlay = document.getElementById('modal-overlay');
      if (overlay.classList.contains('active')) {
        closeModal();
        const url = new URL(window.location);
        url.searchParams.delete('company');
        window.history.pushState({}, '', url);
      }
    }

    // b to bookmark in modal
    if (e.key === 'b' && !e.ctrlKey && !e.metaKey) {
      const active = document.activeElement;
      if (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA') {
        const overlay = document.getElementById('modal-overlay');
        if (overlay.classList.contains('active')) {
          const nameEl = document.querySelector('.modal-company-name');
          if (nameEl) {
            // Get only the direct text, not signal badge text
            const companyName = nameEl.childNodes[0].textContent.trim();
            toggleBookmark(companyName);
            openCompanyModal(companyName); // refresh modal
          }
        }
      }
    }
  });
}

// ─── URL STATE ───
// Filters a link can carry, e.g. companies.html?sector=Nuclear Energy or
// ?special=spacexAlumni. They are read at load and applied by
// renderFirstCompanies(), because the menus stay empty until the company
// section scrolls into view.
const LINK_FILTERS = {
  sector: 'sector-filter',
  country: 'country-filter',
  state: 'state-filter',
  special: 'special-filter',
  q: 'search-input'
};
let linkFilters = {};

function initURLState() {
  const params = new URLSearchParams(window.location.search);

  // Open company modal if ?company= present
  const companyParam = params.get('company');
  if (companyParam) {
    setTimeout(() => openCompanyModal(companyParam), 500);
  }

  linkFilters = {};
  Object.entries(LINK_FILTERS).forEach(([param, id]) => {
    if (params.get(param)) linkFilters[id] = params.get(param);
  });
}

// First draw of the company grid, once the menus are filled. Goes through the
// filters when the link (or a visitor who was quicker than the page) set any.
function renderFirstCompanies() {
  Object.entries(linkFilters).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (!el) return;
    // Ignore a value the menu doesn't offer, so a bad link shows everything.
    if (el.options && !Array.from(el.options).some(o => o.value === value)) return;
    el.value = value;
  });
  linkFilters = {};

  const isSet = id => {
    const el = document.getElementById(id);
    return !!(el && el.value && el.value !== 'all');
  };
  if (isSet('country-filter')) updateStateFilterVisibility();
  if (isSet('sector-filter')) {
    // The menu's own handler also marks the chip and fills the vertical menu
    document.getElementById('sector-filter').dispatchEvent(new Event('change'));
  } else if (Object.values(LINK_FILTERS).some(isSet)) {
    applyFilters();
  } else {
    renderCompanies(COMPANIES);
  }
}

// ─── SCROLL ANIMATIONS ───
function initScrollAnimations() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.section-header, .sector-card, .featured-section').forEach(el => {
    observer.observe(el);
  });

  // Re-observe dynamically added sector cards
  const gridObserver = new MutationObserver(() => {
    document.querySelectorAll('.sector-card:not(.observed)').forEach(el => {
      el.classList.add('observed');
      observer.observe(el);
    });
  });

  const sectorsGrid = document.getElementById('sectors-grid');
  if (sectorsGrid) {
    gridObserver.observe(sectorsGrid, { childList: true });
  }
}

// ─── MOBILE MENU ───
function initMobileMenu() {
  const btn = document.querySelector('.mobile-menu-btn');
  const links = document.querySelector('.nav-links');
  if (!btn || !links) return;

  btn.addEventListener('click', () => {
    links.classList.toggle('open');
    btn.classList.toggle('open');
  });

  // Handle dropdown toggles on mobile
  const dropdowns = links.querySelectorAll('.nav-dropdown');
  dropdowns.forEach(dropdown => {
    const mainLink = dropdown.querySelector('.nav-link-main');
    if (mainLink) {
      mainLink.addEventListener('click', (e) => {
        // On mobile, toggle dropdown instead of navigating
        if (window.innerWidth <= 1100) {  // matches the collapsed-nav breakpoint in styles.css (15 Oct 2026)
          e.preventDefault();
          dropdown.classList.toggle('open');
          // Close other dropdowns
          dropdowns.forEach(d => {
            if (d !== dropdown) d.classList.remove('open');
          });
        }
      });
    }
  });

  // Close menu when clicking a final link (not a dropdown toggle)
  links.querySelectorAll('.nav-dropdown-content a, .nav-cta').forEach(a => {
    a.addEventListener('click', () => {
      links.classList.remove('open');
      btn.classList.remove('open');
      dropdowns.forEach(d => d.classList.remove('open'));
    });
  });
}

// ─── MOVEMENT TRACKER ───
function initMovementTracker() {
  const grid = document.getElementById('movement-grid');
  if (!grid) return;

  const companiesWithEvents = COMPANIES
    .filter(c => c.recentEvent)
    .sort((a, b) => b.recentEvent.date.localeCompare(a.recentEvent.date));

  function renderMovements(type) {
    const filtered = type === 'all'
      ? companiesWithEvents
      : companiesWithEvents.filter(c => c.recentEvent.type === type);

    grid.innerHTML = filtered.slice(0, 15).map(c => {
      const evType = c.recentEvent.type;
      return `
        <div class="movement-item" onclick="openCompanyModal('${c.name.replace(/'/g, "\\'")}')">
          <span class="movement-type movement-type-${evType}">${evType}</span>
          <div class="movement-info">
            <div class="movement-company">${c.name} ${renderSignalBadge(c.signal)}</div>
            <div class="movement-text">${c.recentEvent.text}</div>
          </div>
          <span class="movement-date">${c.recentEvent.date}</span>
        </div>
      `;
    }).join('');

    if (filtered.length === 0) {
      grid.innerHTML = '<p style="color: var(--text-muted); padding: 20px;">No events in this category yet.</p>';
    }
  }

  renderMovements('all');

  // Tab handling
  document.querySelectorAll('.movement-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.movement-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      renderMovements(tab.dataset.type);
    });
  });
}

// ─── EXPORT WATCHLIST CSV ───
function exportWatchlistCSV() {
  const savedCompanies = COMPANIES.filter(c => isBookmarked(c.name));
  if (savedCompanies.length === 0) {
    alert('No companies saved to watchlist. Save companies first using the ☆ button.');
    return;
  }

  const headers = ['Name', 'Sector', 'Location', 'Country', 'Stage', 'Total Raised', 'Valuation', 'Founder', 'Signal', 'Score', 'Description'];
  const rows = savedCompanies.map(c => {
    const country = getCountry(c.state, c.location);
    const avg = getAverageScore(c.scores);
    return [
      c.name,
      c.sector,
      c.location,
      country,
      c.fundingStage || '',
      c.totalRaised || '',
      c.valuation || '',
      c.founder || '',
      c.signal || '',
      avg > 0 ? avg.toFixed(1) : '',
      `"${(c.description || '').replace(/"/g, '""')}"`
    ].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `innovators-league-watchlist-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── EXPORT FILTERED COMPANY LIST ───
function exportCompanyList() {
  // Re-run filter logic to get current filtered set
  const sectorEl = document.getElementById('sector-filter');
  const countryEl = document.getElementById('country-filter');
  const stateEl = document.getElementById('state-filter');
  const stageEl = document.getElementById('stage-filter');
  const cityEl = document.getElementById('city-filter');
  const specialEl = document.getElementById('special-filter');
  const backedEl = document.getElementById('backed-filter');
  const searchEl = document.getElementById('search-input');

  const sector = sectorEl?.value || 'all';
  const country = countryEl?.value || 'all';
  const stateCode = stateEl?.value || 'all';
  const stage = stageEl?.value || 'all';
  const city = cityEl?.value || 'all';
  const special = specialEl?.value || 'all';
  const backed = backedEl?.value || 'all';
  const searchTerm = (searchEl?.value || '').toLowerCase();

  let companies = COMPANIES || [];

  if (sector && sector !== 'all') companies = companies.filter(c => c.sector === sector);
  if (country && country !== 'all') companies = companies.filter(c => getCountry(c.state, c.location) === country);
  if (stateCode && stateCode !== 'all') companies = companies.filter(c => c.state === stateCode && getCountry(c.state, c.location) === 'United States');
  if (stage && stage !== 'all') companies = companies.filter(c => c.fundingStage === stage);
  if (city && city !== 'all') companies = companies.filter(c => c.location && c.location.trim() === city);
  if (special === 'innovator50') companies = companies.filter(c => isInROS50(c.name));
  if (special === 'govContracts') companies = companies.filter(c => getGovContractCompanySet().has(c.name));
  if (special === 'spacexAlumni') {
    const spacexAlumni = getFounderNetworkSet('SpaceX Mafia');
    companies = companies.filter(c => spacexAlumni.has(c.name));
  }
  if (backed && backed !== 'all') companies = companies.filter(c => matchesBackedFilter(c, backed));
  if (searchTerm) {
    companies = companies.filter(c => {
      const hay = (c.name + ' ' + c.sector + ' ' + c.location + ' ' + (c.founder || '') + ' ' + (c.description || '')).toLowerCase();
      return hay.includes(searchTerm);
    });
  }

  if (companies.length === 0) {
    alert('No companies to export. Adjust your filters first.');
    return;
  }

  var data = companies.map(function(c) {
    return {
      Name: c.name,
      Sector: c.sector,
      Location: c.location,
      Stage: c.fundingStage || '',
      'Total Raised': c.totalRaised || '',
      Valuation: c.valuation || '',
      Signal: c.signal || '',
      Founder: c.founder || ''
    };
  });
  exportToCSV(data, 'innovators-league-companies.csv');
}

// ─── VALUATION LEADERBOARD ───
function parseValuation(val) {
  if (!val) return 0;
  // Extract number and unit (B/M/T) that appears immediately after
  const match = val.match(/\$?([\d,.]+)\s*([BMTbmt])/);
  if (!match) return 0;
  const num = parseFloat(match[1].replace(/,/g, ''));
  if (isNaN(num)) return 0;
  const unit = match[2].toUpperCase();
  if (unit === 'T') return num * 1000000000000;
  if (unit === 'B') return num * 1000000000;
  if (unit === 'M') return num * 1000000;
  return num;
}

function parseFunding(val) {
  if (!val) return 0;
  // Extract number and unit (B/M/T) that appears immediately after
  const match = val.match(/\$?([\d,.]+)\s*([BMTbmt])/);
  if (!match) return 0;
  const num = parseFloat(match[1].replace(/,/g, ''));
  if (isNaN(num)) return 0;
  const unit = match[2].toUpperCase();
  if (unit === 'T') return num * 1000000000000;
  if (unit === 'B') return num * 1000000000;
  if (unit === 'M') return num * 1000000;
  return num;
}

function initLeaderboard() {
  const grid = document.getElementById('leaderboard-grid');
  if (!grid) return;

  // Populate sector dropdown
  const sectorSelect = document.getElementById('lb-sector');
  if (sectorSelect) {
    const sectors = [...new Set(COMPANIES.map(c => c.sector))].sort();
    sectors.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      sectorSelect.appendChild(opt);
    });
  }

  function renderLeaderboard() {
    grid.innerHTML = '';
    const sortBy = document.getElementById('lb-sort')?.value || 'valuation';
    const stage = document.getElementById('lb-stage')?.value || 'all';
    const sector = document.getElementById('lb-sector')?.value || 'all';
    const countVal = document.getElementById('lb-count')?.value || '25';

    // Filter
    let filtered = COMPANIES.filter(c => {
      if (stage === 'private') return c.fundingStage !== 'Public' && !c.fundingStage?.includes('Alphabet');
      if (stage === 'public') return c.fundingStage === 'Public' || c.fundingStage?.includes('Alphabet');
      if (stage === 'pre-ipo') return c.fundingStage === 'Pre-IPO' || c.fundingStage === 'Late Stage';
      return true;
    }).filter(c => {
      if (sector !== 'all') return c.sector === sector;
      return true;
    });

    // Sort
    filtered = filtered.map(c => ({
      ...c,
      _val: parseValuation(c.valuation),
      _raised: parseFunding(c.totalRaised),
      _score: c.scores ? getAverageScore(c.scores) : 0
    }));

    if (sortBy === 'valuation') {
      filtered.sort((a, b) => b._val - a._val);
      filtered = filtered.filter(c => c._val > 0);
    } else if (sortBy === 'score') {
      filtered.sort((a, b) => b._score - a._score);
      filtered = filtered.filter(c => c._score > 0);
    } else if (sortBy === 'funding') {
      filtered.sort((a, b) => b._raised - a._raised);
      filtered = filtered.filter(c => c._raised > 0);
    } else {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    }

    const totalCount = filtered.length;
    const maxCount = countVal === 'all' ? filtered.length : parseInt(countVal);
    filtered = filtered.slice(0, maxCount);

    // Stats
    const statsEl = document.getElementById('lb-stats');
    if (statsEl) {
      const totalVal = filtered.reduce((sum, c) => sum + c._val, 0);
      const totalRaised = filtered.reduce((sum, c) => sum + c._raised, 0);
      const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
      statsEl.innerHTML = `
        <span class="lb-stat"><strong>${filtered.length}</strong> of ${totalCount} companies</span>
        <span class="lb-stat">Combined Value: <strong>${formatValuation(totalVal)}</strong></span>
        <span class="lb-stat">Total Raised: <strong>${formatValuation(totalRaised)}</strong></span>
        <span class="lb-stat" style="margin-left:auto; color:var(--text-muted); font-size:11px;">Valuations: live stock caps + latest funding rounds · updated ${today}</span>
      `;
    }

    // Find max value for bar scaling
    const maxVal = filtered.length > 0 ? filtered[0]._val : 1;

    filtered.forEach((c, i) => {
      const rank = i + 1;
      const rankClass = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'normal';
      const rankSymbol = rank <= 3 ? ['🥇','🥈','🥉'][rank - 1] : `#${rank}`;
      const sectorInfo = SECTORS[c.sector] || { icon: '📦', color: '#6b7280' };
      const signalBadge = c.signal ? renderSignalBadge(c.signal) : '';
      const scoreBadge = c._score > 0 ? `<span class="lb-score-badge">${c._score.toFixed(1)}</span>` : '';
      const barWidth = sortBy === 'valuation' ? (maxVal > 0 ? (c._val / maxVal * 100) : 0) :
                       sortBy === 'score' ? (c._score * 10) :
                       sortBy === 'funding' ? (filtered[0]._raised > 0 ? (c._raised / filtered[0]._raised * 100) : 0) : 50;

      const valDisplay = c.valuation || '—';
      const raisedDisplay = c.totalRaised || '—';
      const stageDisplay = c.fundingStage || '';

      const row = document.createElement('div');
      row.className = 'leaderboard-row';
      row.innerHTML = `
        <div class="leaderboard-rank ${rankClass}">${rankSymbol}</div>
        <div class="leaderboard-company">
          <span class="leaderboard-name">${c.name} ${signalBadge} ${scoreBadge}</span>
          <span class="leaderboard-sector">${sectorInfo.icon} ${c.sector}</span>
        </div>
        <div class="leaderboard-valuation">${valDisplay}</div>
        <div class="leaderboard-bar">
          <div class="leaderboard-bar-fill" style="width: 0%"></div>
        </div>
        <div class="leaderboard-raised">${raisedDisplay}</div>
        <div class="leaderboard-stage">${stageDisplay}</div>
      `;

      row.addEventListener('click', () => openCompanyModal(c.name));
      grid.appendChild(row);

      // Animate bar
      setTimeout(() => {
        row.querySelector('.leaderboard-bar-fill').style.width = `${barWidth}%`;
      }, 80 + i * 40);
    });
  }

  // Attach event listeners
  ['lb-sort', 'lb-stage', 'lb-sector', 'lb-count'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', renderLeaderboard);
  });

  // Ranking tab switching
  const rankingTabs = document.querySelectorAll('.ranking-tab');
  const valuationView = document.getElementById('valuation-view');
  const efficiencyView = document.getElementById('efficiency-view');

  rankingTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      rankingTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const ranking = tab.dataset.ranking;
      if (ranking === 'valuation') {
        if (valuationView) valuationView.style.display = 'block';
        if (efficiencyView) efficiencyView.style.display = 'none';
      } else {
        if (valuationView) valuationView.style.display = 'none';
        if (efficiencyView) efficiencyView.style.display = 'block';
      }
    });
  });

  renderLeaderboard();
}

// ─── CAPITAL EFFICIENCY LEADERBOARD ───
function initEfficiencyLeaderboard() {
  const grid = document.getElementById('efficiency-grid');
  if (!grid) return;

  // Populate sector dropdown
  const sectorSelect = document.getElementById('eff-sector');
  if (sectorSelect) {
    const sectors = [...new Set(COMPANIES.map(c => c.sector))].sort();
    sectors.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      sectorSelect.appendChild(opt);
    });
  }

  function renderEfficiencyLeaderboard() {
    grid.innerHTML = '';
    const sector = document.getElementById('eff-sector')?.value || 'all';
    const countVal = document.getElementById('eff-count')?.value || '25';

    // Filter companies with both valuation and funding data
    let filtered = COMPANIES.filter(c => {
      const val = parseValuation(c.valuation);
      const raised = parseFunding(c.totalRaised);
      return val > 0 && raised > 0;
    });

    // Sector filter
    if (sector !== 'all') {
      filtered = filtered.filter(c => c.sector === sector);
    }

    // Calculate efficiency metrics
    filtered = filtered.map(c => {
      const val = parseValuation(c.valuation);
      const raised = parseFunding(c.totalRaised);
      const efficiency = raised > 0 ? val / raised : 0;
      return {
        ...c,
        _val: val,
        _raised: raised,
        _efficiency: efficiency
      };
    });

    // Sort by efficiency (valuation to funding ratio)
    filtered.sort((a, b) => b._efficiency - a._efficiency);

    const totalCount = filtered.length;
    const maxCount = countVal === 'all' ? filtered.length : parseInt(countVal);
    filtered = filtered.slice(0, maxCount);

    // Find max efficiency for bar scaling
    const maxEfficiency = filtered.length > 0 ? filtered[0]._efficiency : 1;

    filtered.forEach((c, i) => {
      const rank = i + 1;
      const rankClass = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'normal';
      const rankSymbol = rank <= 3 ? ['🥇','🥈','🥉'][rank - 1] : `#${rank}`;
      const sectorInfo = SECTORS[c.sector] || { icon: '📦', color: '#6b7280' };
      const barWidth = maxEfficiency > 0 ? (c._efficiency / maxEfficiency * 100) : 0;

      const row = document.createElement('div');
      row.className = 'efficiency-row';
      row.innerHTML = `
        <div class="leaderboard-rank ${rankClass}">${rankSymbol}</div>
        <div class="leaderboard-company">
          <span class="leaderboard-name">${c.name}</span>
          <span class="leaderboard-sector">${sectorInfo.icon} ${c.sector}</span>
        </div>
        <div class="efficiency-multiple">
          <span class="efficiency-value">${c._efficiency.toFixed(1)}x</span>
        </div>
        <div class="leaderboard-bar">
          <div class="leaderboard-bar-fill efficiency-bar" style="width: 0%"></div>
        </div>
        <div class="efficiency-details">
          <span class="eff-val">${formatValuation(c._val)}</span>
          <span class="eff-divider">÷</span>
          <span class="eff-raised">${formatValuation(c._raised)}</span>
        </div>
      `;

      row.addEventListener('click', () => openCompanyModal(c.name));
      grid.appendChild(row);

      // Animate bar
      setTimeout(() => {
        row.querySelector('.leaderboard-bar-fill').style.width = `${barWidth}%`;
      }, 80 + i * 40);
    });
  }

  // Attach event listeners
  ['eff-sector', 'eff-count'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', renderEfficiencyLeaderboard);
  });

  renderEfficiencyLeaderboard();
}

// ─── ENHANCED COMPARE VIEW ───
function openCompareView() {
  if (compareList.length < 2) return;

  const companies = compareList.map(name => COMPANIES.find(c => c.name === name)).filter(Boolean);
  if (companies.length < 2) return;

  const cols = companies.length + 1;
  const gridCols = `180px repeat(${companies.length}, 1fr)`;

  // Color palette for radar chart
  const chartColors = [
    { bg: 'rgba(255, 107, 44, 0.2)', border: '#ff6b2c' },
    { bg: 'rgba(34, 197, 94, 0.2)', border: '#22c55e' },
    { bg: 'rgba(96, 165, 250, 0.2)', border: '#60a5fa' },
    { bg: 'rgba(168, 85, 247, 0.2)', border: '#a855f7' },
    { bg: 'rgba(236, 72, 153, 0.2)', border: '#ec4899' }
  ];

  // Get Innovator Scores for each company
  const innovatorScores = companies.map(c => {
    if (typeof getInnovatorScore === 'function') {
      return getInnovatorScore(c.name);
    }
    return null;
  });

  // Enhanced metrics including Innovator Score
  const metrics = [
    { label: 'Sector', key: c => c.sector },
    { label: 'Location', key: c => c.location },
    { label: 'Stage', key: c => c.fundingStage || 'N/A' },
    { label: 'Total Raised', key: c => c.totalRaised || 'N/A' },
    { label: 'Valuation', key: c => c.valuation || 'N/A' },
    { label: 'Signal', key: c => c.signal ? renderSignalBadge(c.signal) : 'None' },
    { label: 'Avg Score', key: c => c.scores ? getAverageScore(c.scores).toFixed(1) + '/10' : 'N/A', highlight: true },
    { label: 'Team', key: c => c.scores ? c.scores.team + '/10' : 'N/A' },
    { label: 'Traction', key: c => c.scores ? c.scores.traction + '/10' : 'N/A' },
    { label: 'Tech Moat', key: c => c.scores ? c.scores.techMoat + '/10' : 'N/A' },
    { label: 'Market', key: c => c.scores ? c.scores.market + '/10' : 'N/A' },
    { label: 'Momentum', key: c => c.scores ? c.scores.momentum + '/10' : 'N/A' },
    { label: 'Founder', key: c => c.founder || 'N/A' },
    { label: 'Latest Event', key: c => c.recentEvent ? c.recentEvent.text : 'N/A' }
  ];

  // Generate key differentiators
  const differentiators = [];
  const valMetrics = ['team', 'traction', 'techMoat', 'market', 'momentum'];
  valMetrics.forEach(m => {
    const vals = companies.map(c => c.scores ? c.scores[m] || 0 : 0);
    const maxIdx = vals.indexOf(Math.max(...vals));
    const minIdx = vals.indexOf(Math.min(...vals));
    if (vals[maxIdx] - vals[minIdx] >= 2) {
      differentiators.push({
        metric: m.charAt(0).toUpperCase() + m.slice(1).replace(/([A-Z])/g, ' $1'),
        leader: companies[maxIdx].name,
        value: vals[maxIdx],
        diff: vals[maxIdx] - vals[minIdx]
      });
    }
  });
  differentiators.sort((a, b) => b.diff - a.diff);

  // Build Innovator Score comparison section
  const hasInnovatorScores = innovatorScores.some(s => s !== null);
  let innovatorScoreSection = '';
  if (hasInnovatorScores) {
    const tierColors = { elite: '#22c55e', strong: '#60a5fa', promising: '#f59e0b', early: '#6b7280' };
    innovatorScoreSection = `
      <div class="compare-iscore-section">
        <h3 style="font-family: var(--font-display); font-size: 16px; color: var(--text-primary); margin-bottom: 16px;">Innovator Score™ Comparison</h3>
        <div class="compare-iscore-grid" style="display: grid; grid-template-columns: repeat(${companies.length}, 1fr); gap: 16px;">
          ${companies.map((c, i) => {
            const score = innovatorScores[i];
            if (!score) {
              return `<div class="compare-iscore-card no-data"><span class="compare-iscore-name">${c.name}</span><span class="compare-iscore-na">No Score</span></div>`;
            }
            const tc = tierColors[score.tier] || '#6b7280';
            return `
              <div class="compare-iscore-card" style="border-color: ${tc}20;">
                <div class="compare-iscore-header">
                  <span class="compare-iscore-name">${c.name}</span>
                  <span class="compare-iscore-tier" style="background: ${tc}20; color: ${tc};">${score.tier.toUpperCase()}</span>
                </div>
                <div class="compare-iscore-total" style="color: ${tc};">${score.composite.toFixed(0)}</div>
                <div class="compare-iscore-dims">
                  <div class="compare-iscore-dim"><span>Tech</span><span>${score.techMoat}/10</span></div>
                  <div class="compare-iscore-dim"><span>Momentum</span><span>${score.momentum}/10</span></div>
                  <div class="compare-iscore-dim"><span>Team</span><span>${score.teamPedigree}/10</span></div>
                  <div class="compare-iscore-dim"><span>Market</span><span>${score.marketGravity}/10</span></div>
                  <div class="compare-iscore-dim"><span>Efficiency</span><span>${score.capitalEfficiency}/10</span></div>
                  <div class="compare-iscore-dim"><span>Gov</span><span>${score.govTraction}/10</span></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // Build Patent/Alt Data comparison if available
  let dataIntelSection = '';
  const patentData = companies.map(c => typeof PATENT_INTEL !== 'undefined' ? PATENT_INTEL.find(p => p.company === c.name) : null);
  const altData = companies.map(c => typeof ALT_DATA_SIGNALS !== 'undefined' ? ALT_DATA_SIGNALS.find(a => a.company === c.name) : null);
  const hasPatentData = patentData.some(p => p !== null);
  const hasAltData = altData.some(a => a !== null);

  if (hasPatentData || hasAltData) {
    dataIntelSection = `
      <div class="compare-intel-section">
        <h3 style="font-family: var(--font-display); font-size: 16px; color: var(--text-primary); margin-bottom: 16px;">Data Intelligence</h3>
        <div class="compare-intel-grid" style="display: grid; grid-template-columns: ${gridCols};">
          ${hasPatentData ? `
            <div class="compare-intel-row" style="display: grid; grid-template-columns: ${gridCols};">
              <div class="compare-label">Patents</div>
              ${patentData.map(p => `<div class="compare-value" style="text-align: center;">${p ? p.totalPatents : 'N/A'}</div>`).join('')}
            </div>
            <div class="compare-intel-row" style="display: grid; grid-template-columns: ${gridCols};">
              <div class="compare-label">IP Moat Score</div>
              ${patentData.map(p => {
                if (!p) return '<div class="compare-value" style="text-align: center;">N/A</div>';
                const color = p.ipMoatScore >= 8 ? '#22c55e' : p.ipMoatScore >= 6 ? '#f59e0b' : '#6b7280';
                return `<div class="compare-value" style="text-align: center; color: ${color}; font-weight: 600;">${p.ipMoatScore}/10</div>`;
              }).join('')}
            </div>
          ` : ''}
          ${hasAltData ? `
            <div class="compare-intel-row" style="display: grid; grid-template-columns: ${gridCols};">
              <div class="compare-label">Hiring Velocity</div>
              ${altData.map(a => {
                if (!a) return '<div class="compare-value" style="text-align: center;">N/A</div>';
                const hc = { surging: '#22c55e', growing: '#60a5fa', stable: '#f59e0b', declining: '#ef4444' };
                return `<div class="compare-value" style="text-align: center; color: ${hc[a.hiringVelocity] || '#6b7280'};">${(a.hiringVelocity || '').toUpperCase()}</div>`;
              }).join('')}
            </div>
            <div class="compare-intel-row" style="display: grid; grid-template-columns: ${gridCols};">
              <div class="compare-label">Signal Strength</div>
              ${altData.map(a => `<div class="compare-value" style="text-align: center;">${a ? a.signalStrength + '/10' : 'N/A'}</div>`).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  const body = document.getElementById('modal-body');
  body.innerHTML = `
    <div class="compare-modal-header">
      <span class="modal-sector-badge" style="background: linear-gradient(135deg, var(--accent-dim), rgba(96, 165, 250, 0.1)); color: var(--accent);">⚖️ COMPARISON</span>
      <h2 class="modal-company-name">Company Comparison</h2>
      <p style="color: var(--text-muted); font-size: 14px;">Side-by-side analysis of ${companies.length} companies</p>
    </div>

    <!-- Company Quick Cards -->
    <div class="compare-quick-cards" style="display: grid; grid-template-columns: repeat(${companies.length}, 1fr); gap: 16px; margin-bottom: 24px;">
      ${companies.map((c, i) => {
        const sectorInfo = SECTORS[c.sector] || { color: '#6b7280', icon: '📦' };
        return `
          <div class="compare-quick-card" style="background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: 12px; padding: 16px; border-left: 3px solid ${chartColors[i % chartColors.length].border};">
            <div style="font-size: 11px; color: ${sectorInfo.color}; margin-bottom: 4px;">${sectorInfo.icon} ${c.sector}</div>
            <div style="font-family: var(--font-display); font-weight: 700; font-size: 18px; color: var(--text-primary); margin-bottom: 4px;">${c.name}</div>
            ${c.valuation ? `<div style="color: var(--accent); font-weight: 600; font-size: 14px;">${c.valuation}</div>` : ''}
            <div style="color: var(--text-muted); font-size: 12px; margin-top: 8px;">${c.location}</div>
          </div>
        `;
      }).join('')}
    </div>

    <!-- Radar Chart Section -->
    <div class="compare-radar-section">
      <h3 style="font-family: var(--font-display); font-size: 16px; color: var(--text-primary); margin-bottom: 16px;">Intelligence Score Comparison</h3>
      <div class="compare-radar-container">
        <canvas id="compare-radar-chart" width="400" height="300"></canvas>
      </div>
      <div class="compare-legend">
        ${companies.map((c, i) => `
          <div class="compare-legend-item">
            <span class="compare-legend-color" style="background: ${chartColors[i % chartColors.length].border}"></span>
            <span class="compare-legend-name">${c.name}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- Innovator Score Section -->
    ${innovatorScoreSection}

    <!-- Key Differentiators -->
    ${differentiators.length > 0 ? `
    <div class="compare-differentiators">
      <h3 style="font-family: var(--font-display); font-size: 16px; color: var(--text-primary); margin-bottom: 12px;">Key Differentiators</h3>
      <div class="differentiator-grid">
        ${differentiators.slice(0, 3).map(d => `
          <div class="differentiator-card">
            <span class="differentiator-metric">${d.metric}</span>
            <span class="differentiator-leader">${d.leader}</span>
            <span class="differentiator-value">${d.value}/10 (+${d.diff.toFixed(1)} lead)</span>
          </div>
        `).join('')}
      </div>
    </div>
    ` : ''}

    <!-- Data Intelligence Section -->
    ${dataIntelSection}

    <!-- Metrics Table -->
    <div class="compare-grid" style="margin-top: 24px;">
      <div class="compare-header-row" style="display: grid; grid-template-columns: ${gridCols};">
        <div class="compare-label">Metric</div>
        ${companies.map((c, i) => {
          return `<div style="text-align: center;">
            <div style="font-family: var(--font-display); font-weight: 700; font-size: 14px; color: ${chartColors[i % chartColors.length].border};">${c.name}</div>
          </div>`;
        }).join('')}
      </div>
      ${metrics.map(m => `
        <div class="compare-data-row" style="display: grid; grid-template-columns: ${gridCols};">
          <div class="compare-label">${m.label}</div>
          ${companies.map(c => `<div class="compare-value ${m.highlight ? 'highlight' : ''}" style="text-align: center;">${m.key(c)}</div>`).join('')}
        </div>
      `).join('')}
    </div>

    <!-- Share/Export -->
    <div class="compare-actions-footer">
      <button class="compare-share-btn" id="compare-share-btn">📋 Copy Link</button>
    </div>
  `;

  // Add share button functionality
  document.getElementById('compare-share-btn')?.addEventListener('click', () => {
    shareComparison();
    const btn = document.getElementById('compare-share-btn');
    if (btn) {
      const original = btn.innerHTML;
      btn.innerHTML = '✓ Copied!';
      btn.style.background = '#22c55e';
      setTimeout(() => {
        btn.innerHTML = original;
        btn.style.background = '';
      }, 2000);
    }
  });

  document.getElementById('modal-overlay').classList.add('active');
  document.body.style.overflow = 'hidden';

  // Update URL with comparison state
  const url = new URL(window.location);
  url.searchParams.set('compare', compareList.join(','));
  window.history.replaceState({}, '', url);

  // Initialize radar chart after DOM is ready
  setTimeout(() => {
    const ctx = document.getElementById('compare-radar-chart');
    if (ctx && typeof Chart !== 'undefined') {
      new Chart(ctx, {
        type: 'radar',
        data: {
          labels: ['Team', 'Traction', 'Tech Moat', 'Market', 'Momentum'],
          datasets: companies.map((c, i) => ({
            label: c.name,
            data: c.scores ? [
              c.scores.team || 0,
              c.scores.traction || 0,
              c.scores.techMoat || 0,
              c.scores.market || 0,
              c.scores.momentum || 0
            ] : [0, 0, 0, 0, 0],
            backgroundColor: chartColors[i % chartColors.length].bg,
            borderColor: chartColors[i % chartColors.length].border,
            borderWidth: 2,
            pointBackgroundColor: chartColors[i % chartColors.length].border,
            pointBorderColor: '#fff',
            pointHoverBackgroundColor: '#fff',
            pointHoverBorderColor: chartColors[i % chartColors.length].border
          }))
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            r: {
              beginAtZero: true,
              max: 10,
              ticks: {
                stepSize: 2,
                color: '#9ca3af',
                backdropColor: 'transparent'
              },
              pointLabels: {
                color: '#e5e7eb',
                font: { family: "'Space Grotesk', sans-serif", size: 12, weight: 600 }
              },
              grid: { color: 'rgba(255,255,255,0.1)' },
              angleLines: { color: 'rgba(255,255,255,0.1)' }
            }
          },
          plugins: {
            legend: { display: false }
          }
        }
      });
    }
  }, 100);
}

// Share comparison URL
function shareComparison() {
  const url = new URL(window.location);
  url.searchParams.set('compare', compareList.join(','));
  navigator.clipboard.writeText(url.toString()).then(() => {
    alert('Comparison URL copied to clipboard!');
  });
}

// ─── SMOOTH SCROLL (runs after DOMContentLoaded via initSmoothScroll) ───
function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.querySelector(a.getAttribute('href'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

// ─── LIVE TICKER — matches Growth Signals for consistent fresh data ───
// Uses GROWTH_SIGNALS (same source as Signals section) as primary, plus
// live deals_auto.json for funding rounds. Dates format as "April 16".
function formatTickerDate(s) {
  if (!s) return '';
  const str = String(s).trim();
  // Strip leading "Apr" prefix if already pre-formatted
  if (/^[A-Za-z]{3,} \d+/.test(str)) return str.split(',')[0];
  // Handle YYYY-MM (monthly granularity) — pick mid-month
  const ymMatch = str.match(/^(\d{4})-(\d{2})$/);
  if (ymMatch) {
    const d = new Date(Number(ymMatch[1]), Number(ymMatch[2]) - 1, 15);
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  }
  // Handle YYYY-MM-DD and ISO
  const d = new Date(str);
  if (!isNaN(d)) {
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  }
  return str;
}

function initNewsTicker() {
  const scroll = document.getElementById('ticker-scroll');
  if (!scroll) return;

  // ONLY frontier-tech news headlines of real importance — no stock moves,
  // no hiring, no gov contracts, no patents. Just actual news stories.
  // Source: COMPANY_SIGNALS_AUTO (from aggregate_news.js RSS pipeline
  // with Round 6 quality gates: garbage filter + title-match + relevance).
  // HIGH impact only, so the bar is funding rounds / IPO filings / major
  // acquisitions / regulatory approvals that made real news.
  let items = [];

  const newsSource = (typeof COMPANY_SIGNALS_AUTO !== 'undefined' && Array.isArray(COMPANY_SIGNALS_AUTO))
    ? COMPANY_SIGNALS_AUTO
    : (typeof COMPANY_SIGNALS !== 'undefined' && Array.isArray(COMPANY_SIGNALS) ? COMPANY_SIGNALS : []);

  if (newsSource.length > 0) {
    // HIGH-impact items only. LOW and MEDIUM are still in the Live Signals
    // panel, but the scrolling ticker stays premium-only.
    const headlines = newsSource
      .filter(s => s && s.headline && (s.impact === 'high'))
      .slice(0, 20);

    items = headlines.map(s => ({
      text: `${s.company ? s.company + ': ' : ''}${s.headline}`,
      time: s.source ? `via ${s.source}` : (s.time || ''),
      priority: 'high',
      kind: 'news'
    }));
  }

  const renderTicker = (allItems) => {
    scroll.innerHTML = '';
    allItems.forEach((item, i) => {
      if (i > 0) {
        const divider = document.createElement('span');
        divider.className = 'ticker-divider';
        scroll.appendChild(divider);
      }
      const el = document.createElement('span');
      el.className = `ticker-item ticker-priority-${item.priority || 'high'}`;
      el.innerHTML = `<span>${item.text}</span><span class="ticker-time">${item.time || ''}</span>`;
      scroll.appendChild(el);
    });
  };

  if (items.length > 0) {
    renderTicker(items);
  } else {
    // Nothing fresh + HIGH-impact — hide the entire bar rather than show filler
    const bar = document.getElementById('news-ticker');
    if (bar) bar.style.display = 'none';
  }
}

// ─── FIELD NOTES — Founder Intelligence from the ROS network ───
function initFieldNotes() {
  const grid = document.getElementById('fn-grid');
  if (!grid) return;
  if (typeof FIELD_NOTES === 'undefined' || FIELD_NOTES.length === 0) return;

  const TYPE_CONFIG = {
    'podcast':      { label: 'Podcast',       emoji: '🎙️' },
    'interview':    { label: 'Interview',     emoji: '💬' },
    'site-visit':   { label: 'Site Visit',    emoji: '🏭' },
    'founder-call': { label: 'Founder Call',  emoji: '📞' },
    'flash-take':   { label: 'Flash Take',    emoji: '⚡' },
    'post':         { label: 'Substack',      emoji: '📝' }
  };

  const CONVICTION_LABELS = {
    'strong-buy': 'Strong Buy',
    'buy': 'Buy',
    'hold': 'Hold',
    'watch': 'Watch'
  };

  // Round 7m: merge in Substack RSS auto-feed so the grid stays fresh
  // between hand-curated notes.
  var mergedNotes = (typeof mergeAuto === 'function')
    ? mergeAuto(FIELD_NOTES, getAutoGlobal('FIELD_NOTES_AUTO'), function(n) { return n && (n.title || n.id); })
    : FIELD_NOTES;

  // Show the latest 6 notes
  const notes = mergedNotes.slice(0, 6);

  notes.forEach(note => {
    const typeConf = TYPE_CONFIG[note.type] || { label: note.type, emoji: '📝' };
    const convictionLabel = CONVICTION_LABELS[note.conviction] || note.conviction;
    const dateStr = new Date(note.date + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });

    const founderLine = note.founder
      ? `<div class="fn-founder">${note.founder}${note.founderTitle ? ', ' + note.founderTitle : ''}</div>`
      : '';

    const quoteBlock = note.pullQuote
      ? `<blockquote class="fn-pull-quote">"${note.pullQuote}"</blockquote>`
      : '';

    const insightBlock = note.insight
      ? `<p class="fn-insight">${note.insight}</p>`
      : '';

    const topicsHtml = note.topics
      ? `<div class="fn-topics">${note.topics.map(t => `<span class="fn-topic">${t}</span>`).join('')}</div>`
      : '';

    const sourceLink = note.sourceUrl
      ? `<a href="${note.sourceUrl}" target="_blank" rel="noopener" class="fn-source-link" onclick="event.stopPropagation()">${note.source} &rarr;</a>`
      : `<span class="fn-source">${note.source}</span>`;

    const card = document.createElement('div');
    card.className = 'fn-card';
    card.innerHTML = `
      <div class="fn-card-header">
        <span class="fn-type-badge ${note.type}">${typeConf.emoji} ${typeConf.label}</span>
        <span class="fn-date">${dateStr}</span>
      </div>
      <h3 class="fn-title">${note.title}</h3>
      ${founderLine}
      <p class="fn-hook">${note.hook}</p>
      ${quoteBlock}
      ${insightBlock}
      ${topicsHtml}
      <div class="fn-footer">
        <span class="fn-company-pill" data-company="${note.company}" title="View company profile">${note.company}</span>
        <span class="fn-conviction ${note.conviction}">${convictionLabel}</span>
      </div>
      <div class="fn-source-row">${sourceLink}</div>
    `;

    // Click on company pill opens company modal
    const pill = card.querySelector('.fn-company-pill');
    if (pill) {
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        openCompanyModal(note.company);
      });
    }

    // Click on card opens company modal too
    card.addEventListener('click', () => {
      openCompanyModal(note.company);
    });

    grid.appendChild(card);
  });
}

// ─── MARKET PULSE ───
function initMarketPulse() {
  const grid = document.getElementById('market-pulse-grid');
  if (!grid) return;

  // Prefer live STOCK_PRICES (auto-updated every 6 hours), fallback to static MARKET_PULSE
  let stocks = [];
  if (typeof STOCK_PRICES !== 'undefined' && Object.keys(STOCK_PRICES).length > 0) {
    // STOCK_PRICES is an object keyed by ticker
    const trackedTickers = ['PLTR', 'NVDA', 'RKLB', 'JOBY', 'ACHR', 'PL', 'LUNR', 'IONQ', 'OKLO', 'RXRX'];
    stocks = trackedTickers
      .filter(t => STOCK_PRICES[t])
      .map(t => {
        const s = STOCK_PRICES[t];
        const pct = s.changePercent || 0;
        return {
          name: s.company,
          ticker: t,
          valuation: s.marketCap || 'N/A',
          change: (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%',
          trend: pct >= 0 ? 'up' : 'down'
        };
      });
  } else if (typeof MARKET_PULSE !== 'undefined') {
    stocks = MARKET_PULSE;
  }
  if (stocks.length === 0) return;

  stocks.forEach(stock => {
    const card = document.createElement('div');
    card.className = 'pulse-card';
    card.innerHTML = `
      <div class="pulse-ticker">${stock.ticker}</div>
      <div class="pulse-name">${stock.name}</div>
      <div>
        <span class="pulse-val">${stock.valuation}</span>
        <span class="pulse-change ${stock.trend}">${stock.change}</span>
      </div>
    `;
    card.addEventListener('click', () => openCompanyModal(stock.name));
    grid.appendChild(card);
  });
}

// ─── CAPITAL FLOWS TABS ───
function initCapitalFlowsTabs() {
  const tabs = document.querySelectorAll('.capital-tab');
  const panels = document.querySelectorAll('.capital-panel');

  if (tabs.length === 0) return;

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.dataset.tab;

      // Update tab states
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      // Update panel visibility using classes
      panels.forEach(panel => {
        if (panel.dataset.panel === targetTab) {
          panel.classList.add('active');
        } else {
          panel.classList.remove('active');
        }
      });
    });
  });
}

// ─── FUNDING TRACKER ───
function initFundingTracker() {
  const grid = document.getElementById('funding-tracker-grid');
  if (!grid || typeof FUNDING_TRACKER === 'undefined') return;

  const FT_INITIAL_COUNT = 20;
  const FT_STEP_SIZE = 20;
  let ftShownCount = FT_INITIAL_COUNT;

  function renderFunding() {
    grid.innerHTML = '';
    // Simplified 4-column header — removed Stage and Lead Investor (irrelevant noise)
    const header = document.createElement('div');
    header.className = 'funding-row funding-row-header funding-row-simple';
    header.innerHTML = `
      <span>Company</span>
      <span>Amount</span>
      <span>Valuation</span>
      <span>Date</span>
    `;
    grid.appendChild(header);

    const total = FUNDING_TRACKER.length;
    const visibleRounds = FUNDING_TRACKER.slice(0, ftShownCount);

    visibleRounds.forEach(round => {
      const row = document.createElement('div');
      row.className = 'funding-row funding-row-simple';
      const stageText = round.lastRound || round.stage || '';
      // Stage shown as small sublabel under company name (available but de-emphasized)
      row.innerHTML = `
        <span class="funding-company">
          ${escapeHtml(round.company || '')}
          ${stageText ? `<span class="funding-company-sub">${escapeHtml(stageText)}</span>` : ''}
        </span>
        <span class="funding-amount">${escapeHtml(round.lastRoundAmount || round.amount || '—')}</span>
        <span class="funding-val">${escapeHtml(round.valuation || '—')}</span>
        <span class="funding-date">${escapeHtml(round.lastRoundDate || round.date || '—')}</span>
      `;
      row.addEventListener('click', () => openCompanyModal(round.company));
      grid.appendChild(row);
    });

    if (total > FT_INITIAL_COUNT) {
      const remaining = total - ftShownCount;
      const actions = document.createElement('div');
      actions.className = 'paginated-list-actions';
      if (remaining > 0) {
        const nextBatch = Math.min(FT_STEP_SIZE, remaining);
        actions.innerHTML = `<button class="show-more-btn" type="button" data-ft-action="show-more">Show ${nextBatch} more rounds <span class="show-more-count">(${remaining} remaining)</span></button>`;
      } else {
        actions.innerHTML = `<button class="show-more-btn show-less-btn" type="button" data-ft-action="show-less">Show less</button>`;
      }
      grid.appendChild(actions);
      const btn = actions.querySelector('[data-ft-action]');
      if (btn) {
        btn.addEventListener('click', () => {
          if (btn.getAttribute('data-ft-action') === 'show-more') {
            ftShownCount = Math.min(ftShownCount + FT_STEP_SIZE, total);
          } else {
            ftShownCount = FT_INITIAL_COUNT;
            grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          renderFunding();
        });
      }
    }
  }

  renderFunding();
}

// ─── EVENTS & EXPERIENCES ───
function initEvents() {
  const grid = document.getElementById('events-grid');
  if (!grid || typeof COMMUNITY_EVENTS === 'undefined') return;
  if (!COMMUNITY_EVENTS.length) {
    // No events scheduled (the placeholder list was removed 11 Oct 2026): hide the section and the links to it.
    const sec = document.getElementById('events');
    if (sec) sec.style.display = 'none';
    document.querySelectorAll('a[href="#events"]').forEach(a => { a.style.display = 'none'; });
    return;
  }

  const typeConfig = {
    microsalon: { label: 'Micro-Salon', color: '#FF6B2C', bg: 'rgba(255,107,44,0.12)' },
    showcase:   { label: 'Showcase',    color: '#60a5fa', bg: 'rgba(96,165,250,0.12)' },
    summit:     { label: 'Summit',      color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)' },
    'field-trip': { label: 'Field Trip', color: '#22c55e', bg: 'rgba(34,197,94,0.12)' }
  };

  function eventCardHTML(evt) {
    const cfg = typeConfig[evt.type] || typeConfig.showcase;
    const statusBadge = evt.status === 'accepting'
      ? '<span class="event-status accepting">Accepting RSVPs</span>'
      : '<span class="event-status upcoming">Coming Soon</span>';

    return `
      <div class="event-card">
        <div class="event-card-top">
          <span class="event-type-badge" style="background:${cfg.bg};color:${cfg.color};">${cfg.label}</span>
          ${statusBadge}
        </div>
        <h3 class="event-name">${evt.name}</h3>
        <div class="event-meta">
          <span class="event-location">\u{1F4CD} ${evt.location}</span>
          <span class="event-quarter">\u{1F4C5} ${evt.quarter}</span>
        </div>
        <p class="event-description">${evt.description}</p>
        <div class="event-card-bottom">
          <span class="event-capacity">${evt.capacity} spots</span>
          <button class="event-rsvp-btn" onclick="openPartnerPortal('event-rsvp', '${evt.name.replace(/'/g, "\\'")}')">Request Invite</button>
        </div>
      </div>
    `;
  }

  const EVENTS_INITIAL_COUNT = 12;
  const EVENTS_STEP_SIZE = 12;
  let eventsShownCount = EVENTS_INITIAL_COUNT;

  function renderEvents() {
    const total = COMMUNITY_EVENTS.length;
    const visible = COMMUNITY_EVENTS.slice(0, eventsShownCount);
    let html = visible.map(eventCardHTML).join('');
    const remaining = total - eventsShownCount;
    if (total > EVENTS_INITIAL_COUNT) {
      if (remaining > 0) {
        const nextBatch = Math.min(EVENTS_STEP_SIZE, remaining);
        html += `<div class="paginated-list-actions"><button class="show-more-btn" type="button" data-events-action="show-more">Show ${nextBatch} more events <span class="show-more-count">(${remaining} remaining)</span></button></div>`;
      } else {
        html += `<div class="paginated-list-actions"><button class="show-more-btn show-less-btn" type="button" data-events-action="show-less">Show less</button></div>`;
      }
    }
    grid.innerHTML = html;
    const btn = grid.querySelector('[data-events-action]');
    if (btn) {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('data-events-action') === 'show-more') {
          eventsShownCount = Math.min(eventsShownCount + EVENTS_STEP_SIZE, total);
        } else {
          eventsShownCount = EVENTS_INITIAL_COUNT;
          grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        renderEvents();
      });
    }
  }

  renderEvents();
}

// ─── SECTOR MOMENTUM INDEX ───
function initSectorMomentum() {
  const grid = document.getElementById('momentum-grid');
  if (!grid || typeof SECTOR_MOMENTUM === 'undefined') return;

  SECTOR_MOMENTUM.forEach((item, i) => {
    const sectorInfo = SECTORS[item.sector] || { icon: '📊' };
    const scoreClass = item.momentum >= 80 ? 'high' : item.momentum >= 60 ? 'mid' : 'low';
    const trendClass = `momentum-trend-${item.trend}`;

    const row = document.createElement('div');
    row.className = 'momentum-row';
    row.innerHTML = `
      <div class="momentum-sector-name">
        <span class="momentum-sector-icon">${sectorInfo.icon}</span>
        ${item.sector}
      </div>
      <div class="momentum-score ${scoreClass}">${item.momentum}</div>
      <div class="momentum-bar-bg">
        <div class="momentum-bar-fill ${scoreClass}" style="width: 0%"></div>
      </div>
      <div class="momentum-trend ${trendClass}">${item.trend}</div>
      <div class="momentum-funding">${item.fundingQ} Q1</div>
    `;

    grid.appendChild(row);

    // Animate bar
    setTimeout(() => {
      row.querySelector('.momentum-bar-fill').style.width = `${item.momentum}%`;
    }, 200 + i * 80);
  });
}

// ─── IPO & EXIT PIPELINE ───
function initIPOPipeline() {
  const grid = document.getElementById('ipo-grid');
  if (!grid || typeof IPO_PIPELINE === 'undefined') return;

  const IPO_INITIAL_COUNT = 15;
  const IPO_STEP_SIZE = 15;
  let ipoShownCount = IPO_INITIAL_COUNT;

  function renderIPOs() {
    grid.innerHTML = '';
    const total = IPO_PIPELINE.length;
    const visible = IPO_PIPELINE.slice(0, ipoShownCount);

    visible.forEach(item => {
      const card = document.createElement('div');
      card.className = 'ipo-card';

      const sectorInfo = SECTORS[item.sector] || { icon: '', color: '#6b7280' };

      card.innerHTML = `
        <div style="font-size: 11px; color: ${sectorInfo.color}; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px;">${sectorInfo.icon} ${item.sector}</div>
        <div class="ipo-company">${item.company}</div>
        <div class="ipo-status ipo-status-${item.likelihood}">${item.status}</div>
        <div class="ipo-meta">
          <div class="ipo-meta-item">
            <div class="ipo-meta-label">Timeline</div>
            <div class="ipo-meta-value">${item.estimatedDate}</div>
          </div>
          <div class="ipo-meta-item">
            <div class="ipo-meta-label">Est. Valuation</div>
            <div class="ipo-meta-value" style="color: var(--accent);">${item.estimatedValuation}</div>
          </div>
        </div>
      `;

      card.addEventListener('click', () => openCompanyModal(item.company));
      grid.appendChild(card);
    });

    if (total > IPO_INITIAL_COUNT) {
      const remaining = total - ipoShownCount;
      const actions = document.createElement('div');
      actions.className = 'paginated-list-actions';
      if (remaining > 0) {
        const nextBatch = Math.min(IPO_STEP_SIZE, remaining);
        actions.innerHTML = `<button class="show-more-btn" type="button" data-ipo-action="show-more">Show ${nextBatch} more <span class="show-more-count">(${remaining} remaining)</span></button>`;
      } else {
        actions.innerHTML = `<button class="show-more-btn show-less-btn" type="button" data-ipo-action="show-less">Show less</button>`;
      }
      grid.appendChild(actions);
      const btn = actions.querySelector('[data-ipo-action]');
      if (btn) {
        btn.addEventListener('click', () => {
          if (btn.getAttribute('data-ipo-action') === 'show-more') {
            ipoShownCount = Math.min(ipoShownCount + IPO_STEP_SIZE, total);
          } else {
            ipoShownCount = IPO_INITIAL_COUNT;
            grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          renderIPOs();
        });
      }
    }
  }

  renderIPOs();
}

// ─── TRL DASHBOARD ───
function initTRLDashboard() {
  const legend = document.getElementById('trl-legend');
  const grid = document.getElementById('trl-grid');
  const statsEl = document.getElementById('trl-velocity-stats');
  const sectorFilter = document.getElementById('trl-sector-filter');
  const sortSelect = document.getElementById('trl-sort');
  if (!grid || typeof TRL_DEFINITIONS === 'undefined' || typeof TRL_RANKINGS === 'undefined') return;

  // Velocity display config
  const VELOCITY_CONFIG = {
    2:  { emoji: '\uD83D\uDE80', label: 'Fast',    cssClass: 'velocity-fast' },
    1:  { emoji: '\u2191',       label: 'Moving',  cssClass: 'velocity-moving' },
    0:  { emoji: '\u2192',       label: 'Steady',  cssClass: 'velocity-steady' },
    '-1': { emoji: '\u2193',     label: 'Stalled', cssClass: 'velocity-stalled' }
  };

  // Render legend
  if (legend) {
    legend.innerHTML = Object.entries(TRL_DEFINITIONS).map(([level, def]) =>
      `<div class="trl-legend-item">
        <div class="trl-level-badge" style="background:${def.color};">${level}</div>
        <div class="trl-legend-text">
          <div class="trl-legend-label">${def.label}</div>
        </div>
      </div>`
    ).join('');
  }

  // Populate sector filter from COMPANIES that match TRL_RANKINGS
  if (sectorFilter && typeof COMPANIES !== 'undefined' && typeof SECTORS !== 'undefined') {
    const trlCompanyNames = new Set(TRL_RANKINGS.map(r => r.company));
    const sectors = new Set();
    COMPANIES.forEach(c => {
      if (trlCompanyNames.has(c.name) && c.sector) sectors.add(c.sector);
    });
    Array.from(sectors).sort().forEach(sector => {
      const opt = document.createElement('option');
      opt.value = sector;
      opt.textContent = sector;
      sectorFilter.appendChild(opt);
    });
  }

  // Helper: get sector for a company
  function getCompanySector(companyName) {
    if (typeof COMPANIES === 'undefined') return null;
    const comp = COMPANIES.find(x => x.name === companyName);
    return comp ? comp.sector : null;
  }

  // Helper: get sector info
  function getSectorInfo(companyName) {
    if (typeof COMPANIES === 'undefined' || typeof SECTORS === 'undefined') return { icon: '\uD83D\uDCE6', color: '#6b7280' };
    const comp = COMPANIES.find(x => x.name === companyName);
    return comp ? (SECTORS[comp.sector] || { icon: '\uD83D\uDCE6', color: '#6b7280' }) : { icon: '\uD83D\uDCE6', color: '#6b7280' };
  }

  // Helper: render a velocity badge
  function velocityBadge(velocity) {
    const cfg = VELOCITY_CONFIG[velocity] || VELOCITY_CONFIG[0];
    return `<span class="trl-velocity-badge ${cfg.cssClass}">${cfg.emoji} ${cfg.label}</span>`;
  }

  // Helper: render a company chip
  function renderChip(c) {
    const sectorInfo = getSectorInfo(c.company);
    return `<div class="trl-company-chip" onclick="openCompanyModal('${c.company}')" title="${c.note}">
      <span style="color:${sectorInfo.color}">${sectorInfo.icon}</span>
      <span class="trl-company-name">${c.company}</span>
      ${velocityBadge(c.velocity)}
      <span class="trl-company-note">${c.note.substring(0, 60)}${c.note.length > 60 ? '...' : ''}</span>
    </div>`;
  }

  // Render stats row
  function renderStats(items) {
    if (!statsEl) return;
    const highTrl = items.filter(c => c.trl >= 7).length;
    const advancing = items.filter(c => c.velocity > 0).length;
    const sectorsSet = new Set();
    items.forEach(c => {
      const s = getCompanySector(c.company);
      if (s) sectorsSet.add(s);
    });
    statsEl.innerHTML = `
      <div class="trl-stat-item">
        <span class="trl-stat-value">${highTrl}</span>
        <span class="trl-stat-label">companies at TRL 7+</span>
      </div>
      <div class="trl-stat-item">
        <span class="trl-stat-value">${advancing}</span>
        <span class="trl-stat-label">advancing this year</span>
      </div>
      <div class="trl-stat-item">
        <span class="trl-stat-value">${sectorsSet.size}</span>
        <span class="trl-stat-label">sectors represented</span>
      </div>
    `;
  }

  // Main render function
  function renderTRLGrid() {
    grid.innerHTML = '';
    const selectedSector = sectorFilter ? sectorFilter.value : 'all';
    const sortMode = sortSelect ? sortSelect.value : 'trl-desc';

    // Filter by sector
    let items = TRL_RANKINGS;
    if (selectedSector !== 'all') {
      items = items.filter(c => getCompanySector(c.company) === selectedSector);
    }

    // Render stats for filtered set
    renderStats(items);

    if (sortMode === 'velocity') {
      // Group by velocity level (descending: 2, 1, 0, -1)
      const velocityLabels = {
        2:  { title: 'Rapid Advancement', subtitle: 'Moved 2+ TRL levels', color: '#22c55e' },
        1:  { title: 'Advancing', subtitle: 'Moved 1 TRL level', color: '#60a5fa' },
        0:  { title: 'Steady', subtitle: 'Stable at current TRL', color: '#6b7280' },
        '-1': { title: 'Setback', subtitle: 'Experienced regression', color: '#ef4444' }
      };
      const grouped = {};
      items.forEach(item => {
        const key = String(item.velocity);
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
      });
      [2, 1, 0, -1].forEach(vel => {
        const key = String(vel);
        if (!grouped[key] || grouped[key].length === 0) return;
        const info = velocityLabels[key];
        const section = document.createElement('div');
        section.className = 'trl-row';
        const companies = grouped[key];
        section.innerHTML = `
          <div class="trl-row-header">
            <div class="trl-row-badge" style="background:${info.color};">${VELOCITY_CONFIG[key].emoji} ${info.title}</div>
            <div class="trl-row-info">
              <span class="trl-row-label">${info.subtitle}</span>
              <span class="trl-row-count">${companies.length} companies</span>
            </div>
          </div>
          <div class="trl-row-companies">
            ${companies.map(c => renderChip(c)).join('')}
          </div>
        `;
        grid.appendChild(section);
      });
    } else {
      // Group by TRL level
      const grouped = {};
      items.forEach(item => {
        if (!grouped[item.trl]) grouped[item.trl] = [];
        grouped[item.trl].push(item);
      });
      const sortedKeys = Object.keys(grouped).sort((a, b) =>
        sortMode === 'trl-asc' ? a - b : b - a
      );
      sortedKeys.forEach(trl => {
        const def = TRL_DEFINITIONS[trl];
        const section = document.createElement('div');
        section.className = 'trl-row';
        const companies = grouped[trl];
        section.innerHTML = `
          <div class="trl-row-header">
            <div class="trl-row-badge" style="background:${def.color};">TRL ${trl}</div>
            <div class="trl-row-info">
              <span class="trl-row-label">${def.label}</span>
              <span class="trl-row-count">${companies.length} companies</span>
            </div>
          </div>
          <div class="trl-row-companies">
            ${companies.map(c => renderChip(c)).join('')}
          </div>
        `;
        grid.appendChild(section);
      });
    }
  }

  // Attach event listeners
  if (sectorFilter) sectorFilter.addEventListener('change', renderTRLGrid);
  if (sortSelect) sortSelect.addEventListener('change', renderTRLGrid);

  // Initial render
  renderTRLGrid();
}

// ─── DEAL TRACKER ───
function initDealTracker() {
  const grid = document.getElementById('deal-grid');
  if (!grid || typeof DEAL_TRACKER === 'undefined') return;

  const DEAL_INITIAL_COUNT = 20;
  const DEAL_STEP_SIZE = 20;
  let dealShownCount = DEAL_INITIAL_COUNT;
  let currentDealFilter = 'all';

  function renderDeals(filter) {
    if (filter !== undefined) {
      currentDealFilter = filter;
      dealShownCount = DEAL_INITIAL_COUNT;
    }
    grid.innerHTML = '';
    const deals = currentDealFilter === 'lead'
      ? DEAL_TRACKER.filter(d => d.leadOrParticipant === 'lead')
      : DEAL_TRACKER;

    // Sort by date descending
    deals.sort((a, b) => b.date.localeCompare(a.date));

    // Header
    const header = document.createElement('div');
    header.className = 'deal-row deal-header';
    header.innerHTML = `
      <div class="deal-cell deal-company-col">Company</div>
      <div class="deal-cell deal-investor-col">Investor</div>
      <div class="deal-cell deal-amount-col">Amount</div>
      <div class="deal-cell deal-round-col">Round</div>
      <div class="deal-cell deal-val-col">Valuation</div>
      <div class="deal-cell deal-date-col">Date</div>
      <div class="deal-cell deal-role-col">Role</div>
    `;
    grid.appendChild(header);

    const visibleDeals = deals.slice(0, dealShownCount);
    visibleDeals.forEach((deal, i) => {
      const row = document.createElement('div');
      row.className = 'deal-row';
      row.style.animationDelay = `${i * 30}ms`;
      const isLead = deal.leadOrParticipant === 'lead';
      row.innerHTML = `
        <div class="deal-cell deal-company-col"><span class="deal-company-link" onclick="openCompanyModal('${deal.company}')">${deal.company}</span></div>
        <div class="deal-cell deal-investor-col">${deal.investor}</div>
        <div class="deal-cell deal-amount-col" style="color:var(--accent);font-weight:600;">${deal.amount}</div>
        <div class="deal-cell deal-round-col">${deal.round}</div>
        <div class="deal-cell deal-val-col">${deal.valuation || '—'}</div>
        <div class="deal-cell deal-date-col">${deal.date}</div>
        <div class="deal-cell deal-role-col"><span class="deal-role ${isLead ? 'deal-role-lead' : ''}">${isLead ? '★ Lead' : 'Participant'}</span></div>
      `;
      grid.appendChild(row);
    });

    const remaining = deals.length - dealShownCount;
    if (remaining > 0 || deals.length > DEAL_INITIAL_COUNT) {
      const actions = document.createElement('div');
      actions.className = 'paginated-list-actions';
      if (remaining > 0) {
        const nextBatch = Math.min(DEAL_STEP_SIZE, remaining);
        actions.innerHTML = `<button class="show-more-btn" type="button" data-deal-action="show-more">Show ${nextBatch} more deals <span class="show-more-count">(${remaining} remaining)</span></button>`;
      } else {
        actions.innerHTML = `<button class="show-more-btn show-less-btn" type="button" data-deal-action="show-less">Show less</button>`;
      }
      grid.appendChild(actions);
      const btn = actions.querySelector('[data-deal-action]');
      if (btn) {
        btn.addEventListener('click', () => {
          if (btn.getAttribute('data-deal-action') === 'show-more') {
            dealShownCount = Math.min(dealShownCount + DEAL_STEP_SIZE, deals.length);
          } else {
            dealShownCount = DEAL_INITIAL_COUNT;
            grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          renderDeals();
        });
      }
    }
  }

  renderDeals('all');

  // Filter buttons
  document.querySelectorAll('.deal-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.deal-filter').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderDeals(btn.dataset.filter);
    });
  });
}

// ─── GROWTH SIGNALS ───
function initGrowthSignals() {
  const grid = document.getElementById('signals-grid');
  if (!grid || typeof GROWTH_SIGNALS === 'undefined' || typeof SIGNAL_TYPES === 'undefined') return;

  // Surface methodology callout so users understand how signals work
  if (typeof GROWTH_SIGNAL_METHODOLOGY !== 'undefined') {
    const meth = GROWTH_SIGNAL_METHODOLOGY;
    const methBox = document.createElement('div');
    methBox.className = 'metric-methodology-box compact';
    methBox.innerHTML = `
      <h4 style="margin:0 0 8px;font-size:14px;font-weight:700;">How Growth Signals Work</h4>
      <p style="font-size:13px;color:var(--text-secondary);margin:0 0 12px;line-height:1.5;">
        We track ${Object.keys(meth.signalTypes || {}).length} signal types across every company.
        Each signal is assigned a strength (1-10 scale) and lead time indicating how far in advance it typically predicts performance.
      </p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;">
        ${Object.entries(meth.signalTypes || {}).slice(0, 6).map(([key, val]) => `
          <div style="font-size:12px;padding:8px;background:rgba(255,255,255,0.03);border-radius:6px;">
            <strong style="color:var(--text-primary);">${key.replace(/_/g, ' ')}</strong>
            <span style="color:var(--text-muted);"> — Lead: ${val.leadTime || '?'}</span>
          </div>
        `).join('')}
      </div>
    `;
    grid.parentElement.insertBefore(methBox, grid);
  }

  // Sort by strength (strong first) then date
  const sorted = [...GROWTH_SIGNALS].sort((a, b) => {
    const strengthOrder = { strong: 0, medium: 1, weak: 2 };
    if (strengthOrder[a.strength] !== strengthOrder[b.strength]) return strengthOrder[a.strength] - strengthOrder[b.strength];
    return b.date.localeCompare(a.date);
  });

  sorted.forEach((sig, i) => {
    const type = SIGNAL_TYPES[sig.signal] || { icon: '📊', label: sig.signal };
    const card = document.createElement('div');
    card.className = `signal-card signal-${sig.strength}`;
    card.style.animationDelay = `${i * 40}ms`;

    card.innerHTML = `
      <div class="signal-card-header">
        <span class="signal-type-icon">${type.icon}</span>
        <span class="signal-type-label">${type.label}</span>
        <span class="signal-strength signal-strength-${sig.strength}">${sig.strength}</span>
      </div>
      <div class="signal-company" onclick="openCompanyModal('${sig.company}')">${sig.company}</div>
      <div class="signal-detail">${sig.detail}</div>
      <div class="signal-date">${sig.date}</div>
    `;

    grid.appendChild(card);
  });
}

// ─── MARKET MAP ───
function initMarketMap() {
  const grid = document.getElementById('market-map-grid');
  if (!grid || typeof MARKET_MAP === 'undefined') return;

  Object.entries(MARKET_MAP).forEach(([category, data]) => {
    const card = document.createElement('div');
    card.className = 'market-map-card';

    const renderCompanyList = (companies, className) =>
      companies.map(c =>
        `<span class="market-company ${className}" onclick="openCompanyModal('${c}')">${c}</span>`
      ).join('');

    card.innerHTML = `
      <div class="market-map-header">
        <h3 class="market-map-title">${category}</h3>
        <span class="market-map-tam">${data.totalTAM} TAM</span>
      </div>
      <p class="market-map-desc">${data.description}</p>
      <div class="market-map-trend">${data.keyTrend}</div>
      <div class="market-map-tiers">
        <div class="market-tier">
          <div class="market-tier-label">🏆 Leaders</div>
          <div class="market-tier-companies">${renderCompanyList(data.leaders, 'market-leader')}</div>
        </div>
        <div class="market-tier">
          <div class="market-tier-label">⚡ Challengers</div>
          <div class="market-tier-companies">${renderCompanyList(data.challengers, 'market-challenger')}</div>
        </div>
        <div class="market-tier">
          <div class="market-tier-label">🌱 Emerging</div>
          <div class="market-tier-companies">${renderCompanyList(data.emerging, 'market-emerging')}</div>
        </div>
      </div>
    `;

    grid.appendChild(card);
  });
}

// ─── DATABASE VIEW TOGGLE (Grid ↔ Market Map) ───
function initDatabaseViewToggle() {
  const toggleBtns = document.querySelectorAll('.db-view-btn');
  const companyGrid = document.getElementById('company-grid');
  const marketMapGrid = document.getElementById('market-map-grid');
  const filterBar = document.querySelector('.filter-bar');
  const filterChips = document.getElementById('filter-chips');
  const savedSearches = document.getElementById('saved-searches-bar');
  const noResults = document.getElementById('no-results');
  const resultsCount = document.getElementById('results-count');

  if (!toggleBtns.length || !companyGrid || !marketMapGrid) return;

  toggleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      toggleBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      if (view === 'market-map') {
        companyGrid.style.display = 'none';
        if (noResults) noResults.style.display = 'none';
        if (filterBar) filterBar.style.display = 'none';
        if (filterChips) filterChips.style.display = 'none';
        if (savedSearches) savedSearches.style.display = 'none';
        if (resultsCount) resultsCount.style.display = 'none';
        marketMapGrid.style.display = '';
        // Render market map if not already rendered
        if (!marketMapGrid.children.length) {
          initMarketMap();
        }
      } else {
        companyGrid.style.display = '';
        if (filterBar) filterBar.style.display = '';
        if (filterChips) filterChips.style.display = '';
        if (resultsCount) resultsCount.style.display = '';
        marketMapGrid.style.display = 'none';
      }
    });
  });
}

// ─── MAFIA EXPLORER ───
function initMafiaExplorer() {
  const grid = document.getElementById('mafia-grid');
  if (!grid || typeof FOUNDER_MAFIAS === 'undefined') return;

  // Round 7m: include auto-detected mafias (Y Combinator, MIT CSAIL, etc.)
  var source = (typeof getMergedMafias === 'function') ? getMergedMafias() : FOUNDER_MAFIAS;
  Object.entries(source).forEach(([name, data]) => {
    const card = document.createElement('div');
    card.className = 'mafia-card';

    card.innerHTML = `
      <div class="mafia-card-header" style="border-left: 3px solid ${data.color};">
        <span class="mafia-card-icon">${data.icon}</span>
        <div>
          <h3 class="mafia-card-title">${name}</h3>
          <p class="mafia-card-desc">${data.description}</p>
        </div>
        <span class="mafia-card-count">${data.companies.length}</span>
      </div>
      <div class="mafia-card-companies">
        ${data.companies.map(c => `
          <div class="mafia-company-row" onclick="openCompanyModal('${c.company}')">
            <span class="mafia-company-name">${c.company}</span>
            <span class="mafia-company-founders">${c.founders}</span>
          </div>
        `).join('')}
      </div>
    `;

    grid.appendChild(card);
  });
}

// ─── REVENUE TABLE ───
function initRevenueTable() {
  const grid = document.getElementById('revenue-grid');
  if (!grid || typeof REVENUE_INTEL === 'undefined') return;

  const sorted = [...REVENUE_INTEL].sort((a, b) => {
    const parseRev = (r) => {
      const m = r.match(/\$?([\d.]+)(B|M|T)/);
      if (!m) return 0;
      const val = parseFloat(m[1]);
      if (m[2] === 'T') return val * 1000;
      if (m[2] === 'B') return val;
      return val / 1000;
    };
    return parseRev(b.revenue) - parseRev(a.revenue);
  });

  const header = document.createElement('div');
  header.className = 'revenue-row revenue-header';
  header.innerHTML = `
    <div class="revenue-cell rev-company-col">Company</div>
    <div class="revenue-cell rev-revenue-col">Revenue</div>
    <div class="revenue-cell rev-period-col">Period</div>
    <div class="revenue-cell rev-growth-col">Growth</div>
    <div class="revenue-cell rev-source-col">Source</div>
  `;
  grid.appendChild(header);

  sorted.forEach((rev, i) => {
    const row = document.createElement('div');
    row.className = 'revenue-row';
    row.style.animationDelay = `${i * 30}ms`;
    const isPreRevenue = rev.revenue === 'Pre-Revenue';

    row.innerHTML = `
      <div class="revenue-cell rev-company-col"><span class="deal-company-link" onclick="openCompanyModal('${rev.company}')">${rev.company}</span></div>
      <div class="revenue-cell rev-revenue-col" style="color:${isPreRevenue ? 'var(--text-muted)' : 'var(--accent)'};font-weight:600;">${rev.revenue}</div>
      <div class="revenue-cell rev-period-col">${rev.period}</div>
      <div class="revenue-cell rev-growth-col" style="color:${rev.growth === 'N/A' ? 'var(--text-muted)' : '#22c55e'}">${rev.growth}</div>
      <div class="revenue-cell rev-source-col">${rev.source}</div>
    `;
    grid.appendChild(row);
  });
}

// ─── REQUEST FOR STARTUPS ───
function initRequestForStartups() {
  const grid = document.getElementById('rfs-grid');
  if (!grid || typeof REQUEST_FOR_STARTUPS === 'undefined') return;

  const RFS_INITIAL_COUNT = 10;
  const RFS_STEP_SIZE = 10;
  let rfsShownCount = RFS_INITIAL_COUNT;

  function renderRFS() {
    grid.innerHTML = '';
    const total = REQUEST_FOR_STARTUPS.length;
    const visible = REQUEST_FOR_STARTUPS.slice(0, rfsShownCount);

    visible.forEach((rfs, i) => {
      const card = document.createElement('div');
      card.className = `rfs-card rfs-${rfs.urgency}`;
      card.style.animationDelay = `${i * 50}ms`;

      const sectorInfo = SECTORS[rfs.sector] || { icon: '📦', color: '#6b7280' };
      const urgencyLabels = { critical: '🔴 Critical', high: '🟠 High', medium: '🟡 Medium' };

      card.innerHTML = `
        <div class="rfs-header">
          <span class="rfs-sector" style="color:${sectorInfo.color}">${sectorInfo.icon} ${rfs.sector}</span>
          <span class="rfs-urgency">${urgencyLabels[rfs.urgency] || rfs.urgency}</span>
        </div>
        <h3 class="rfs-title">${rfs.title}</h3>
        <div class="rfs-requester">Requested by: <strong>${rfs.requestedBy}</strong></div>
        <p class="rfs-problem">${rfs.problem}</p>
        <div class="rfs-bounty">💰 Market Opportunity: <strong>${rfs.bounty}</strong></div>
        <div class="rfs-tags">
          ${rfs.tags.map(t => `<span class="tag">${t}</span>`).join('')}
        </div>
        ${rfs.relatedCompanies.length > 0 ? `
          <div class="rfs-related">
            <span class="rfs-related-label">Companies working on this:</span>
            ${rfs.relatedCompanies.map(c => `<span class="rfs-related-company" onclick="openCompanyModal('${c}')">${c}</span>`).join('')}
          </div>
        ` : ''}
      `;

      grid.appendChild(card);
    });

    if (total > RFS_INITIAL_COUNT) {
      const remaining = total - rfsShownCount;
      const actions = document.createElement('div');
      actions.className = 'paginated-list-actions';
      if (remaining > 0) {
        const nextBatch = Math.min(RFS_STEP_SIZE, remaining);
        actions.innerHTML = `<button class="show-more-btn" type="button" data-rfs-action="show-more">Show ${nextBatch} more requests <span class="show-more-count">(${remaining} remaining)</span></button>`;
      } else {
        actions.innerHTML = `<button class="show-more-btn show-less-btn" type="button" data-rfs-action="show-less">Show less</button>`;
      }
      grid.appendChild(actions);
      const btn = actions.querySelector('[data-rfs-action]');
      if (btn) {
        btn.addEventListener('click', () => {
          if (btn.getAttribute('data-rfs-action') === 'show-more') {
            rfsShownCount = Math.min(rfsShownCount + RFS_STEP_SIZE, total);
          } else {
            rfsShownCount = RFS_INITIAL_COUNT;
            grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          renderRFS();
        });
      }
    }
  }

  renderRFS();
}

// ═══════════════════════════════════════════════════════════════
// INNOVATOR SCORE™ RANKINGS
// ═══════════════════════════════════════════════════════════════
// Weekly digest cache — loaded lazily once per page view
let WEEKLY_DIGEST_CACHE = null;
async function loadWeeklyDigest() {
  if (WEEKLY_DIGEST_CACHE !== null) return WEEKLY_DIGEST_CACHE;
  try {
    const resp = await fetch('data/weekly_scoring_digest.json', { cache: 'no-store' });
    if (!resp.ok) { WEEKLY_DIGEST_CACHE = false; return false; }
    WEEKLY_DIGEST_CACHE = await resp.json();
    return WEEKLY_DIGEST_CACHE;
  } catch (e) {
    WEEKLY_DIGEST_CACHE = false;
    return false;
  }
}

// ─── Per-company weekly history (sparkline source) ───
let WEEKLY_HISTORY_CACHE = null;
async function loadWeeklyHistory() {
  if (WEEKLY_HISTORY_CACHE !== null) return WEEKLY_HISTORY_CACHE;
  try {
    const resp = await fetch('data/weekly_history.json', { cache: 'no-store' });
    if (!resp.ok) { WEEKLY_HISTORY_CACHE = false; return false; }
    WEEKLY_HISTORY_CACHE = await resp.json();
    return WEEKLY_HISTORY_CACHE;
  } catch (e) {
    WEEKLY_HISTORY_CACHE = false;
    return false;
  }
}

/** Return the composite-delta for a company from last-week to this-week.
 *  Returns null if history doesn't have 2 data points yet. */
function getCompositeDelta(company) {
  const h = WEEKLY_HISTORY_CACHE;
  if (!h || !h.companies || !h.companies[company]) return null;
  const hist = h.companies[company];
  if (hist.length < 2) return null;
  return hist[hist.length - 1].c - hist[hist.length - 2].c;
}

/** Return a compact SVG sparkline of a company's composite over the last
 *  8-26 weeks. width/height are px; color auto-selects green/red. */
function renderSparkline(company, opts = {}) {
  const h = WEEKLY_HISTORY_CACHE;
  if (!h || !h.companies || !h.companies[company]) return '';
  const hist = h.companies[company];
  if (hist.length < 2) return '';

  const w = opts.width || 80;
  const hpx = opts.height || 22;
  const pad = 2;

  const values = hist.map(e => e.c);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const range = (maxV - minV) || 1;
  const dx = (w - pad * 2) / Math.max(1, values.length - 1);

  // Build polyline
  const pts = values.map((v, i) => {
    const x = pad + i * dx;
    const y = hpx - pad - ((v - minV) / range) * (hpx - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  const first = values[0];
  const last = values[values.length - 1];
  const color = last > first ? '#22c55e' : (last < first ? '#ef4444' : '#94a3b8');

  return `
    <svg width="${w}" height="${hpx}" viewBox="0 0 ${w} ${hpx}" style="vertical-align:middle;">
      <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${(pad + (values.length - 1) * dx).toFixed(1)}" cy="${(hpx - pad - ((last - minV) / range) * (hpx - pad * 2)).toFixed(1)}" r="2" fill="${color}"/>
    </svg>
  `;
}

/** Render a small delta arrow next to a composite score.  E.g. "▲ +3.5" */
function renderCompositeDelta(company, opts = {}) {
  const delta = getCompositeDelta(company);
  if (delta === null || Math.abs(delta) < 0.1) return '';
  const up = delta > 0;
  const arrow = up ? '▲' : '▼';
  const color = up ? '#22c55e' : '#ef4444';
  const sign = up ? '+' : '';
  const size = opts.size || 11;
  return `<span style="color:${color};font-size:${size}px;font-weight:600;margin-left:4px;white-space:nowrap;" title="Week-over-week change">${arrow} ${sign}${delta.toFixed(1)}</span>`;
}

/** Is this company one of this week's first-time-elite? */
function isFirstTimeElite(company) {
  const d = WEEKLY_DIGEST_CACHE;
  if (!d || !d.first_time_elite) return false;
  return d.first_time_elite.some(c => c.company === company);
}

/** Did this company cross up a tier this week? Returns { from, to } or null. */
function getTierCrossing(company) {
  const d = WEEKLY_DIGEST_CACHE;
  if (!d || !d.tier_crossings) return null;
  const hit = d.tier_crossings.find(c => c.company === company);
  return hit ? { from: hit.from_tier, to: hit.to_tier, firstTimeElite: hit.first_time_elite } : null;
}

/** Render tier-crossing badge — "🏆 NEW ELITE" or "↑ Upgraded to LEADER" etc. */
function renderTierCrossingBadge(company) {
  const cross = getTierCrossing(company);
  if (!cross) return '';
  if (cross.firstTimeElite) {
    return `<span class="tier-cross-badge first-elite" style="display:inline-block;padding:2px 8px;background:linear-gradient(135deg,#fbbf24 0%,#f59e0b 100%);color:#000;border-radius:10px;font-size:10px;font-weight:700;letter-spacing:0.5px;margin-left:6px;vertical-align:middle;" title="First time reaching Elite tier this week">🏆 NEW ELITE</span>`;
  }
  return `<span class="tier-cross-badge tier-up" style="display:inline-block;padding:2px 8px;background:rgba(34,197,94,0.15);color:#22c55e;border-radius:10px;font-size:10px;font-weight:700;letter-spacing:0.5px;margin-left:6px;vertical-align:middle;border:1px solid rgba(34,197,94,0.3);" title="Tier upgraded this week: ${cross.from} → ${cross.to}">↑ ${cross.to.toUpperCase()}</span>`;
}

// Render "This Week's Movers" block (injected above the Frontier Index table)
async function renderWeeklyMovers() {
  const digest = await loadWeeklyDigest();
  if (!digest || !digest.movers_up_top20) return;
  const target = document.getElementById('iscore-weekly-movers');
  if (!target) return;
  const up = digest.movers_up_top20 || [];
  const down = digest.movers_down_top10 || [];
  if (up.length === 0 && down.length === 0) return;

  const card = (m, direction) => {
    const arrow = direction === 'up' ? '▲' : '▼';
    const color = direction === 'up' ? '#22c55e' : '#ef4444';
    const sign = direction === 'up' ? '+' : '';
    const reasonHtml = (m.reasons || []).slice(0, 1).map(r => {
      return `<div style="font-size:11px;color:rgba(255,255,255,0.55);margin-top:4px;line-height:1.3;">${r.replace(/[<>&"]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]))}</div>`;
    }).join('');
    return `
      <div class="wkly-mover" style="padding:12px 14px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:10px;cursor:pointer;" onclick="openCompanyModal('${m.company.replace(/'/g, "\\'")}')">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;">
          <span style="font-weight:600;font-size:13px;">${m.company}</span>
          <span style="color:${color};font-size:13px;font-weight:600;white-space:nowrap;">
            ${arrow} ${sign}${m.delta.toFixed(1)}
          </span>
        </div>
        <div style="display:flex;gap:6px;align-items:baseline;margin-top:2px;">
          <span style="font-size:11px;color:var(--text-secondary);">${m.old_composite.toFixed(1)}</span>
          <span style="font-size:10px;color:var(--text-muted);">→</span>
          <span style="font-size:13px;font-weight:600;color:${color};">${m.new_composite.toFixed(1)}</span>
          <span style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;margin-left:6px;">${m.new_tier}</span>
        </div>
        ${reasonHtml}
      </div>
    `;
  };

  target.innerHTML = `
    <div style="margin:16px 0 28px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:16px;letter-spacing:0.5px;">📊 THIS WEEK'S MOVERS</h3>
        <span style="font-size:11px;color:var(--text-muted);">Week ending ${digest.week_ending} · ${digest.events_processed} events processed</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;">
        ${up.slice(0, 8).map(m => card(m, 'up')).join('')}
        ${down.slice(0, 4).map(m => card(m, 'down')).join('')}
      </div>
    </div>
  `;
}

function initInnovatorScores() {
  if (typeof INNOVATOR_SCORES === 'undefined') return;
  const grid = document.getElementById('iscore-grid');
  if (!grid) return;

  // Ensure a mount point exists for weekly movers panel (inserted once, above grid)
  if (!document.getElementById('iscore-weekly-movers')) {
    const mount = document.createElement('div');
    mount.id = 'iscore-weekly-movers';
    grid.parentNode.insertBefore(mount, grid);
    // Fetch and render asynchronously — also primes the history + digest cache
    (async () => {
      await Promise.all([loadWeeklyDigest(), loadWeeklyHistory()]);
      renderWeeklyMovers();
      // Re-render grid with sparklines + deltas now that history is loaded
      if (typeof _iscoreReRender === 'function') _iscoreReRender(true);
    })();
  }

  // Recalculate composites (Frontier Index™ v3.0 — published methodology)
  // Capital Momentum 25% · Gov Traction 25% · Tech Moat 20% · Operator DNA 15% · Strategic Alignment 15%
  // Capital Efficiency is shown as an auxiliary dim but not weighted in composite.
  INNOVATOR_SCORES.forEach(s => {
    s.composite = s.momentum * 2.5 + s.govTraction * 2.5 + s.techMoat * 2.0 +
                  s.teamPedigree * 1.5 + s.marketGravity * 1.5;
    s.composite = Math.round(s.composite * 10) / 10;
    s.tier = s.composite >= 90 ? 'elite'
           : s.composite >= 80 ? 'exceptional'
           : s.composite >= 70 ? 'leader'
           : s.composite >= 60 ? 'strong'
           : s.composite >= 50 ? 'promising'
           : s.composite >= 40 ? 'emerging'
           : 'early';
  });
  INNOVATOR_SCORES.sort((a, b) => b.composite - a.composite);

  // Populate sector filter
  const sectorSelect = document.getElementById('iscore-sector');
  if (sectorSelect) {
    const companySectors = new Set();
    INNOVATOR_SCORES.forEach(s => {
      const co = COMPANIES.find(c => c.name === s.company);
      if (co) companySectors.add(co.sector);
    });
    [...companySectors].sort().forEach(sec => {
      const opt = document.createElement('option');
      opt.value = sec;
      opt.textContent = sec;
      sectorSelect.appendChild(opt);
    });
  }

  const ISCORE_INITIAL_COUNT = 20;
  const ISCORE_STEP_SIZE = 20;
  let iscoreShownCount = ISCORE_INITIAL_COUNT;

  function renderScores(resetPagination) {
    if (resetPagination) iscoreShownCount = ISCORE_INITIAL_COUNT;

    const sectorVal = document.getElementById('iscore-sector')?.value || 'all';
    const tierVal = document.getElementById('iscore-tier')?.value || 'all';
    let filtered = INNOVATOR_SCORES.filter(s => {
      if (tierVal !== 'all' && s.tier !== tierVal) return false;
      if (sectorVal !== 'all') {
        const co = COMPANIES.find(c => c.name === s.company);
        if (!co || co.sector !== sectorVal) return false;
      }
      return true;
    });

    grid.innerHTML = '';
    const total = filtered.length;
    const visibleScores = filtered.slice(0, iscoreShownCount);

    visibleScores.forEach((s, i) => {
      const tierColors = {
        elite:       '#22c55e',
        exceptional: '#16a34a',
        leader:      '#60a5fa',
        strong:      '#3b82f6',
        promising:   '#f59e0b',
        emerging:    '#fb923c',
        early:       '#6b7280',
      };
      const tierLabels = {
        elite:       'ELITE',
        exceptional: 'EXCEPTIONAL',
        leader:      'LEADER',
        strong:      'STRONG',
        promising:   'PROMISING',
        emerging:    'EMERGING',
        early:       'EARLY',
      };
      const tc = tierColors[s.tier];
      const row = document.createElement('div');
      row.className = 'iscore-row';
      row.style.cursor = 'pointer';
      row.onclick = () => openCompanyModal(s.company);

      const rankBadge = i < 3 ? ['🥇','🥈','🥉'][i] : `#${i + 1}`;

      const sparkline = renderSparkline(s.company, { width: 70, height: 20 });
      const deltaBadge = renderCompositeDelta(s.company, { size: 11 });
      const crossBadge = renderTierCrossingBadge(s.company);

      row.innerHTML = `
        <div class="iscore-rank" style="${i < 3 ? 'font-size:20px;' : ''}">${rankBadge}</div>
        <div class="iscore-info">
          <div class="iscore-name">${s.company}${crossBadge}</div>
          <div class="iscore-note">${s.note || ''}</div>
        </div>
        <div class="iscore-dimensions">
          <div class="iscore-bar" title="Tech Moat: ${s.techMoat}/10"><div class="iscore-bar-fill" style="width:${s.techMoat * 10}%; background:#60a5fa;"></div></div>
          <div class="iscore-bar" title="Momentum: ${s.momentum}/10"><div class="iscore-bar-fill" style="width:${s.momentum * 10}%; background:#f59e0b;"></div></div>
          <div class="iscore-bar" title="Team: ${s.teamPedigree}/10"><div class="iscore-bar-fill" style="width:${s.teamPedigree * 10}%; background:#8b5cf6;"></div></div>
          <div class="iscore-bar" title="Market: ${s.marketGravity}/10"><div class="iscore-bar-fill" style="width:${s.marketGravity * 10}%; background:#22c55e;"></div></div>
          <div class="iscore-bar" title="Efficiency: ${s.capitalEfficiency}/10"><div class="iscore-bar-fill" style="width:${s.capitalEfficiency * 10}%; background:#06b6d4;"></div></div>
          <div class="iscore-bar" title="Gov't: ${s.govTraction}/10"><div class="iscore-bar-fill" style="width:${s.govTraction * 10}%; background:#dc2626;"></div></div>
        </div>
        <div class="iscore-sparkline" style="display:flex;align-items:center;opacity:0.8;min-width:72px;" title="Composite trend — last 26 weeks">${sparkline}</div>
        <div class="iscore-composite" style="border-color:${tc};">
          <span class="iscore-composite-value" style="color:${tc};">${s.composite.toFixed(0)}</span>
          ${deltaBadge}
          <span class="iscore-tier-badge" style="background:${tc}15; color:${tc}; border:1px solid ${tc}40;">${tierLabels[s.tier]}</span>
        </div>
      `;
      grid.appendChild(row);
    });

    // Remove existing pagination actions (from previous render)
    var existingActions = grid.parentElement.querySelector('.paginated-list-actions');
    if (existingActions) existingActions.remove();

    // Add pagination controls
    if (total > ISCORE_INITIAL_COUNT) {
      const remaining = total - iscoreShownCount;
      const actions = document.createElement('div');
      actions.className = 'paginated-list-actions';
      if (remaining > 0) {
        const nextBatch = Math.min(ISCORE_STEP_SIZE, remaining);
        actions.innerHTML = `<button class="show-more-btn" type="button" data-iscore-action="show-more">Show ${nextBatch} more companies <span class="show-more-count">(${remaining} remaining)</span></button>`;
      } else {
        actions.innerHTML = `<button class="show-more-btn show-less-btn" type="button" data-iscore-action="show-less">Show less</button>`;
      }
      grid.after(actions);
      const btn = actions.querySelector('[data-iscore-action]');
      if (btn) {
        btn.addEventListener('click', () => {
          if (btn.getAttribute('data-iscore-action') === 'show-more') {
            iscoreShownCount = Math.min(iscoreShownCount + ISCORE_STEP_SIZE, total);
          } else {
            iscoreShownCount = ISCORE_INITIAL_COUNT;
            grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          renderScores();
        });
      }
    }
  }

  renderScores();
  // Expose re-render hook so async data loaders (history, digest) can refresh
  window._iscoreReRender = renderScores;
  document.getElementById('iscore-sector')?.addEventListener('change', () => renderScores(true));
  document.getElementById('iscore-tier')?.addEventListener('change', () => renderScores(true));
}

// Helper to get innovator score for a company
function getInnovatorScore(companyName) {
  if (typeof INNOVATOR_SCORES === 'undefined') return null;
  return INNOVATOR_SCORES.find(s => s.company === companyName) || null;
}

// ═══════════════════════════════════════════════════════════════
// GOVERNMENT CONTRACT INTELLIGENCE
// ═══════════════════════════════════════════════════════════════
function initGovContracts() {
  if (typeof GOV_CONTRACTS === 'undefined') return;
  const readinessPanel = document.getElementById('gov-readiness-panel');
  const demandPanel = document.getElementById('gov-demand-panel');
  const contractsPanel = document.getElementById('gov-contracts-panel');
  const budgetPanel = document.getElementById('gov-budget-panel');
  const heatmapPanel = document.getElementById('gov-heatmap-panel');
  if (!contractsPanel) return;

  // Tab switching
  document.querySelectorAll('.gov-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.gov-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const tabName = tab.dataset.tab;
      if (readinessPanel) readinessPanel.style.display = tabName === 'readiness' ? '' : 'none';
      if (demandPanel) demandPanel.style.display = tabName === 'demand' ? '' : 'none';
      contractsPanel.style.display = tabName === 'contracts' ? '' : 'none';
      budgetPanel.style.display = tabName === 'budget' ? '' : 'none';
      heatmapPanel.style.display = tabName === 'heatmap' ? '' : 'none';
    });
  });

  // Government Demand Tracker moved to govradar.html — panel no longer
  // rendered here (renderGovDemandTracker removed as dead code).

  // Contractor Readiness Panel
  if (typeof CONTRACTOR_READINESS !== 'undefined' && readinessPanel) {
    // Round 7m: merge curated rows with auto-computed readiness (0-100 scale,
    // derived from govTraction + contract counts + ITAR/clearance keywords).
    const mergedReadiness = (typeof mergeAuto === 'function')
      ? mergeAuto(CONTRACTOR_READINESS, getAutoGlobal('CONTRACTOR_READINESS_AUTO'), function(r) { return r && r.company; })
      : CONTRACTOR_READINESS;
    const sorted = [...mergedReadiness].sort((a, b) => b.readinessScore - a.readinessScore);
    readinessPanel.innerHTML = `
      <div class="readiness-explainer">
        <p><strong>Contractor Readiness Score (0-100):</strong> Composite metric combining TRL level, SBIR phase, security clearances, CMMC certification, past performance ratings, and facility clearance status. Higher scores indicate lower procurement risk.</p>
      </div>
      <div class="readiness-grid">
        ${sorted.map(c => {
          const scoreColor = c.readinessScore >= 90 ? '#22c55e' : c.readinessScore >= 75 ? '#60a5fa' : c.readinessScore >= 60 ? '#f59e0b' : '#ef4444';
          const scoreTier = c.readinessScore >= 90 ? 'PRIME' : c.readinessScore >= 75 ? 'READY' : c.readinessScore >= 60 ? 'DEVELOPING' : 'EARLY';
          return `
            <div class="readiness-card" onclick="openCompanyModal('${c.company.replace(/'/g, "\\'")}')">
              <div class="readiness-header">
                <span class="readiness-company">${c.company}</span>
                <div class="readiness-score-badge" style="background: ${scoreColor}">
                  <span class="readiness-score-num">${c.readinessScore}</span>
                  <span class="readiness-score-tier">${scoreTier}</span>
                </div>
              </div>
              <div class="readiness-metrics">
                <div class="readiness-metric">
                  <span class="readiness-label">TRL</span>
                  <span class="readiness-value">${c.trlLevel}/9</span>
                </div>
                <div class="readiness-metric">
                  <span class="readiness-label">SBIR</span>
                  <span class="readiness-value">${c.sbirPhase}</span>
                </div>
                <div class="readiness-metric">
                  <span class="readiness-label">Clearance</span>
                  <span class="readiness-value">${c.clearanceLevel}</span>
                </div>
                <div class="readiness-metric">
                  <span class="readiness-label">CMMC</span>
                  <span class="readiness-value">Level ${c.cmmcLevel}</span>
                </div>
              </div>
              <div class="readiness-performance">
                <span class="perf-label">Past Performance:</span>
                <span class="perf-contracts">${c.pastPerformance.contractsCompleted} contracts</span>
                <span class="perf-ontime">${c.pastPerformance.onTimeRate}% on-time</span>
                <span class="perf-rating">★ ${c.pastPerformance.avgRating}</span>
              </div>
              <div class="readiness-agencies">
                ${c.keyAgencies.map(a => `<span class="gov-agency-tag">${a}</span>`).join('')}
              </div>
              <div class="readiness-factors">
                ${c.readinessFactors.map(f => `<span class="readiness-factor">✓ ${f}</span>`).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // Filter out duplicates
  const contracts = GOV_CONTRACTS.filter(c => !c.notes?.includes('DUPLICATE'));

  // Contracts Panel - sorted by total value
  const sortedContracts = [...contracts].sort((a, b) => {
    const parseGov = v => {
      if (!v) return 0;
      const m = v.match(/([\d.]+)\s*(B|M|K)?/i);
      if (!m) return 0;
      let val = parseFloat(m[1]);
      const u = (m[2] || '').toUpperCase();
      if (u === 'B') val *= 1000;
      if (u === 'K') val *= 0.001;
      return val;
    };
    return parseGov(b.totalGovValue) - parseGov(a.totalGovValue);
  });

  contractsPanel.innerHTML = sortedContracts.map(c => `
    <div class="gov-contract-row" onclick="openCompanyModal('${(c.company || '').replace(/'/g, "\\'")}')">
      <div class="gov-contract-header">
        <span class="gov-company-name">${c.company}</span>
        <span class="gov-total-value">${c.totalGovValue}</span>
      </div>
      <div class="gov-agencies">${(c.agencies || []).map(a => `<span class="gov-agency-tag">${a}</span>`).join('')}</div>
      <div class="gov-contract-details">
        ${(c.keyContracts || []).slice(0, 2).map(k => `
          <div class="gov-key-contract">
            <span class="gov-contract-agency">${k.agency}</span>
            <span class="gov-contract-program">${k.program}</span>
            <span class="gov-contract-value">${k.value}</span>
          </div>
        `).join('')}
      </div>
      <div class="gov-meta">
        ${c.sbirStatus ? `<span class="sbir-badge sbir-${(c.sbirStatus || '').toLowerCase().replace(/\s/g, '')}">${c.sbirStatus}</span>` : ''}
        ${c.clearanceLevel ? `<span class="clearance-badge cl-${(c.clearanceLevel || '').toLowerCase().replace(/[\s/]/g, '-')}">${c.clearanceLevel}</span>` : ''}
        <span class="gov-rev-pct">${c.govRevenuePercent || ''} gov revenue</span>
      </div>
    </div>
  `).join('');

  // Budget Signals Panel (Round 7m: merge curated + auto sector-activity signals)
  if (typeof BUDGET_SIGNALS !== 'undefined' && budgetPanel) {
    const mergedBudget = (typeof mergeAuto === 'function')
      ? mergeAuto(BUDGET_SIGNALS, getAutoGlobal('BUDGET_SIGNALS_AUTO'), function(b) { return b && b.category; })
      : BUDGET_SIGNALS;
    budgetPanel.innerHTML = mergedBudget.map(b => {
      const change = b.change || '0%';
      const changeCls = change.startsWith('-') ? 'negative' : 'positive';
      const beneficiaries = Array.isArray(b.beneficiaries) ? b.beneficiaries : [];
      const benefitHTML = beneficiaries.length
        ? `<div class="budget-beneficiaries">
             <span class="budget-beneficiaries-label">Beneficiaries:</span>
             ${beneficiaries.map(name => `<span class="budget-beneficiary" onclick="openCompanyModal('${name.replace(/'/g, "\\'")}')">${name}</span>`).join('')}
           </div>`
        : '';
      return `
        <div class="budget-signal-card">
          <div class="budget-signal-header">
            <span class="budget-category">${b.category || ''}</span>
            <span class="budget-change ${changeCls}">${change}</span>
          </div>
          <div class="budget-line-item">${b.budgetLineItem || ''}</div>
          <div class="budget-allocation">${b.allocation || 'TBD'} · ${b.fy || ''}</div>
          <p class="budget-description">${b.description || ''}</p>
          ${benefitHTML}
        </div>
      `;
    }).join('');
  }

  // Agency Heatmap Panel
  if (heatmapPanel) {
    const allAgencies = new Set();
    contracts.forEach(c => (c.agencies || []).forEach(a => allAgencies.add(a)));
    const agencies = [...allAgencies].sort().slice(0, 12);
    const topCompanies = sortedContracts.slice(0, 20);

    let html = '<div class="gov-heatmap-wrapper"><table class="gov-heatmap-table"><thead><tr><th>Company</th>';
    agencies.forEach(a => { html += `<th class="gov-heatmap-agency">${a}</th>`; });
    html += '</tr></thead><tbody>';

    topCompanies.forEach(c => {
      html += `<tr><td class="gov-heatmap-company">${c.company}</td>`;
      agencies.forEach(a => {
        const has = (c.agencies || []).includes(a);
        html += `<td class="gov-heatmap-cell ${has ? 'gov-heatmap-active' : ''}"></td>`;
      });
      html += '</tr>';
    });
    html += '</tbody></table></div>';
    heatmapPanel.innerHTML = html;
  }
}

// ═══════════════════════════════════════════════════════════════
// PATENT INTELLIGENCE & IP MOAT
// ═══════════════════════════════════════════════════════════════
function initPatentIntel() {
  if (typeof PATENT_INTEL === 'undefined' && typeof PATENT_INTEL_AUTO === 'undefined') return;
  const grid = document.getElementById('patent-grid');
  if (!grid) return;

  // Raw CPC classification codes (e.g. "C12Q", "G06N") mean nothing to
  // readers — only render human-readable tech-area labels as tags.
  const isRawCpcCode = t => /^[A-HY]\d{2}[A-Z]?\d*(\/\d+)?$/.test(String(t).trim());

  // Merge editorial PATENT_INTEL with live PATENT_INTEL_AUTO
  const editorialCompanies = new Set();
  const allCards = [];

  // Editorial entries first (have IP moat scores)
  if (typeof PATENT_INTEL !== 'undefined') {
    // Rows pending manual review carry placeholder scores (5/10) and raw CPC
    // codes as "tech areas" — exclude them until an editor verifies them.
    const reviewed = PATENT_INTEL.filter(p => !(p.note || '').includes('Pending manual review'));
    const sorted = [...reviewed].sort((a, b) => (b.ipMoatScore || 0) - (a.ipMoatScore || 0));
    sorted.forEach(p => {
      editorialCompanies.add(p.company);
      // Overlay live patent count if available
      const live = typeof PATENT_INTEL_AUTO !== 'undefined' ? PATENT_INTEL_AUTO.find(lp => lp.company === p.company) : null;
      const patentCount = live ? live.patentCount : p.totalPatents;

      const moatColor = p.ipMoatScore >= 8 ? '#22c55e' : p.ipMoatScore >= 6 ? '#f59e0b' : '#6b7280';
      const moatLabel = p.ipMoatScore >= 8 ? 'HIGH' : p.ipMoatScore >= 6 ? 'MID' : 'LOW';
      allCards.push(`
        <div class="patent-card" onclick="openCompanyModal('${(p.company || '').replace(/'/g, "\\'")}')">
          <div class="patent-card-header">
            <span class="patent-company">${p.company}</span>
            <span class="patent-ip-score" style="background:${moatColor}15; color:${moatColor}; border:1px solid ${moatColor}40;">
              IP: ${p.ipMoatScore}/10 · ${moatLabel}
            </span>
          </div>
          <div class="patent-stats">
            <div class="patent-stat">
              <span class="patent-stat-value">${patentCount}</span>
              <span class="patent-stat-label">Patents${live ? ' (USPTO)' : ''}</span>
            </div>
            <div class="patent-stat">
              <span class="patent-stat-value">${p.velocity}</span>
              <span class="patent-stat-label">Filing Rate</span>
            </div>
            <div class="patent-stat">
              <span class="patent-stat-value patent-trend-${p.velocityTrend}">${p.velocityTrend === 'accelerating' ? '↑ Accel.' : p.velocityTrend === 'steady' ? '→ Steady' : '↓ Slow'}</span>
              <span class="patent-stat-label">Trend</span>
            </div>
          </div>
          <div class="patent-tech-areas">
            ${(p.techAreas || []).filter(t => !isRawCpcCode(t)).map(t => `<span class="patent-tech-tag">${t}</span>`).join('')}
          </div>
          <p class="patent-note">${p.note || ''}</p>
        </div>
      `);
    });
  }

  // Add live-only companies (from PATENT_INTEL_AUTO but not in editorial list)
  if (typeof PATENT_INTEL_AUTO !== 'undefined') {
    const liveOnly = PATENT_INTEL_AUTO
      .filter(p => !editorialCompanies.has(p.company) && p.patentCount > 0)
      .sort((a, b) => b.patentCount - a.patentCount);

    liveOnly.forEach(p => {
      const areas = (p.technologyAreas || []).filter(t => !isRawCpcCode(t)).slice(0, 4);
      allCards.push(`
        <div class="patent-card" onclick="openCompanyModal('${(p.company || '').replace(/'/g, "\\'")}')">
          <div class="patent-card-header">
            <span class="patent-company">${p.company}</span>
            <span class="patent-ip-score" style="background:#60a5fa15; color:#60a5fa; border:1px solid #60a5fa40;">
              USPTO Live
            </span>
          </div>
          <div class="patent-stats">
            <div class="patent-stat">
              <span class="patent-stat-value">${p.patentCount}</span>
              <span class="patent-stat-label">Patents</span>
            </div>
            <div class="patent-stat">
              <span class="patent-stat-value">${areas.length}</span>
              <span class="patent-stat-label">Tech Areas</span>
            </div>
            <div class="patent-stat">
              <span class="patent-stat-value">${p.latestPatentDate || 'N/A'}</span>
              <span class="patent-stat-label">Latest</span>
            </div>
          </div>
          <div class="patent-tech-areas">
            ${areas.map(t => `<span class="patent-tech-tag">${t}</span>`).join('')}
          </div>
        </div>
      `);
    });
  }

  // Show top 20 initially, with "Show More" button
  var PATENT_INITIAL = 20;
  grid.innerHTML = allCards.slice(0, PATENT_INITIAL).join('');

  if (allCards.length > PATENT_INITIAL) {
    var showMoreBtn = document.createElement('button');
    showMoreBtn.className = 'show-more-btn';
    showMoreBtn.textContent = 'Show All ' + allCards.length + ' Patents';
    showMoreBtn.addEventListener('click', function() {
      grid.innerHTML = allCards.join('');
      showMoreBtn.remove();
    });
    grid.after(showMoreBtn);
  }
}

// ═══════════════════════════════════════════════════════════════
// ALTERNATIVE DATA SIGNALS
// ═══════════════════════════════════════════════════════════════
function initAltData() {
  if (typeof ALT_DATA_SIGNALS === 'undefined') return;
  const grid = document.getElementById('alt-data-grid');
  if (!grid) return;

  function renderAltData() {
    const sortVal = document.getElementById('alt-sort')?.value || 'strength';
    let sorted = [...ALT_DATA_SIGNALS];

    if (sortVal === 'strength') sorted.sort((a, b) => (b.signalStrength || 0) - (a.signalStrength || 0));
    else if (sortVal === 'hiring') {
      const hiringOrder = { surging: 4, growing: 3, stable: 2, declining: 1 };
      sorted.sort((a, b) => (hiringOrder[b.hiringVelocity] || 0) - (hiringOrder[a.hiringVelocity] || 0));
    } else sorted.sort((a, b) => (a.company || '').localeCompare(b.company || ''));

    const hiringColors = { surging: '#22c55e', growing: '#60a5fa', stable: '#f59e0b', declining: '#ef4444' };
    const trafficIcons = { up: '↑', flat: '→', down: '↓' };
    const trafficColors = { up: '#22c55e', flat: '#f59e0b', down: '#ef4444' };
    const sentimentColors = { positive: '#22c55e', mixed: '#f59e0b', neutral: '#6b7280', negative: '#ef4444' };

    grid.innerHTML = sorted.map(s => `
      <div class="alt-data-row" onclick="openCompanyModal('${(s.company || '').replace(/'/g, "\\'")}')">
        <div class="alt-data-company">${s.company}</div>
        <div class="alt-data-hiring" style="color:${hiringColors[s.hiringVelocity] || '#6b7280'}">
          ${(s.hiringVelocity || 'unknown').toUpperCase()}
          <span class="alt-data-headcount">${s.headcountEstimate || ''}</span>
        </div>
        <div class="alt-data-traffic" style="color:${trafficColors[s.webTraffic] || '#6b7280'}">
          ${trafficIcons[s.webTraffic] || '?'} ${(s.webTraffic || '').toUpperCase()}
        </div>
        <div class="alt-data-sentiment" style="color:${sentimentColors[s.newsSentiment] || '#6b7280'}">
          ${(s.newsSentiment || 'unknown').toUpperCase()}
        </div>
        <div class="alt-data-signal">
          <div class="alt-signal-bar">
            <div class="alt-signal-fill" style="width:${(s.signalStrength || 0) * 10}%;"></div>
          </div>
          <span class="alt-signal-value">${s.signalStrength || 0}/10</span>
        </div>
        <div class="alt-data-key-signal">${s.keySignal || ''}</div>
      </div>
    `).join('');
  }

  renderAltData();
  document.getElementById('alt-sort')?.addEventListener('change', renderAltData);
}

// ═══════════════════════════════════════════════════════
// REAL-TIME ALERTS CENTER
// ═══════════════════════════════════════════════════════
// Build live alerts from real-time data sources — replaces hardcoded ALERTS_SYSTEM.recentAlerts
// which was a Feb 2026 manual list. Merges news signals + deals + gov contracts.
function buildLiveAlerts() {
  const alerts = [];

  // 1. News signals (auto-updated hourly from RSS)
  const newsSource = (typeof COMPANY_SIGNALS_AUTO !== 'undefined' && Array.isArray(COMPANY_SIGNALS_AUTO))
    ? COMPANY_SIGNALS_AUTO
    : (typeof COMPANY_SIGNALS !== 'undefined' && Array.isArray(COMPANY_SIGNALS) ? COMPANY_SIGNALS : []);
  newsSource.slice(0, 25).forEach((s, i) => {
    alerts.push({
      id: `news-${i}`,
      date: s.date || s.time || new Date().toISOString().slice(0, 10),
      time: s.time || '',
      company: s.company || '',
      category: s.type === 'funding' ? 'funding' : s.type === 'contract' ? 'contracts' : 'signals',
      priority: s.impact === 'high' ? 'high' : (s.impact || 'medium'),
      title: s.headline || s.title || s.text || '',
      summary: s.summary || s.description || '',
      source: s.source || 'RSS',
      sourceUrl: s.link || s.url || '#',
      relatedCompanies: []
    });
  });

  // 2. Recent deals (FUNDING_FEED_AUTO is lazy-loaded, so fall back to COMPANIES deal data if present)
  if (typeof FUNDING_FEED_AUTO !== 'undefined' && Array.isArray(FUNDING_FEED_AUTO)) {
    FUNDING_FEED_AUTO.slice(0, 15).forEach((d, i) => {
      alerts.push({
        id: `deal-${i}`,
        date: d.date || '',
        time: '',
        company: d.company || '',
        category: 'funding',
        priority: 'high',
        title: `${d.company} raises ${d.amount || ''} ${d.round ? '(' + d.round + ')' : ''}`.trim(),
        summary: d.headline || (Array.isArray(d.investors) ? `Lead investors: ${d.investors.join(', ')}` : ''),
        source: d.source || 'Crunchbase',
        sourceUrl: d.url || '#',
        relatedCompanies: []
      });
    });
  }

  // 3. Recent gov contracts (SAM_CONTRACTS_AUTO if loaded)
  if (typeof SAM_CONTRACTS_AUTO !== 'undefined' && Array.isArray(SAM_CONTRACTS_AUTO)) {
    SAM_CONTRACTS_AUTO.slice(0, 10).forEach((c, i) => {
      alerts.push({
        id: `gov-${i}`,
        date: c.date || c.awardDate || '',
        time: '',
        company: c.company || c.awardee || '',
        category: 'contracts',
        priority: 'high',
        title: `${c.company || c.awardee || ''} wins ${c.amount || ''} government contract`.trim(),
        summary: c.description || c.title || '',
        source: c.agency || 'SAM.gov',
        sourceUrl: c.url || 'https://sam.gov',
        relatedCompanies: []
      });
    });
  }

  // Sort newest first, strip blank-title items
  return alerts
    .filter(a => a.title && a.company)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 40);
}

function initAlertsCenter() {
  const feed = document.getElementById('alerts-feed');
  if (!feed) return;

  let currentCategory = 'all';
  let criticalOnly = false;
  const ALERTS_INITIAL_COUNT = 15;
  const ALERTS_STEP_SIZE = 15;
  let alertsShownCount = ALERTS_INITIAL_COUNT;

  // Build alerts from LIVE data sources (not hardcoded ALERTS_SYSTEM.recentAlerts which was Feb 2026 stale)
  const liveAlerts = buildLiveAlerts();

  function renderAlerts(resetPagination) {
    if (resetPagination) alertsShownCount = ALERTS_INITIAL_COUNT;

    let alerts = liveAlerts;

    // Filter by category
    if (currentCategory !== 'all') {
      alerts = alerts.filter(a => a.category === currentCategory);
    }

    // Filter by priority
    if (criticalOnly) {
      alerts = alerts.filter(a => a.priority === 'critical' || a.priority === 'high');
    }

    if (alerts.length === 0) {
      feed.innerHTML = '<div style="text-align: center; padding: 40px; color: var(--text-muted);">No alerts match your filters</div>';
      return;
    }

    const total = alerts.length;
    const visibleAlerts = alerts.slice(0, alertsShownCount);

    const alertsHTML = visibleAlerts.map(alert => {
      const categoryIcon = {
        funding: '💰',
        contracts: '📋',
        leadership: '👤',
        regulatory: '⚖️',
        signals: '📊',
        patents: '📜'
      }[alert.category] || '📌';

      const relatedTags = (alert.relatedCompanies || []).slice(0, 3).map(c =>
        `<span class="alert-tag">${c}</span>`
      ).join('');

      return `
        <div class="alert-item priority-${alert.priority}">
          <div class="alert-header">
            <div class="alert-meta">
              <span class="alert-category ${alert.category}">${categoryIcon} ${alert.category.toUpperCase()}</span>
              <span class="alert-company">${alert.company}</span>
            </div>
            <div class="alert-timestamp">
              <div>${alert.date}</div>
              <div>${alert.time}</div>
            </div>
          </div>

          <div class="alert-title">${alert.title}</div>
          <div class="alert-summary">${alert.summary}</div>

          <div class="alert-footer">
            <div class="alert-tags">${relatedTags}</div>
            <div class="alert-source">
              Source: <a href="${alert.sourceUrl}" target="_blank" rel="noopener">${alert.source}</a>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const remaining = total - alertsShownCount;
    let paginationHTML = '';
    if (total > ALERTS_INITIAL_COUNT) {
      if (remaining > 0) {
        const nextBatch = Math.min(ALERTS_STEP_SIZE, remaining);
        paginationHTML = `<div class="paginated-list-actions"><button class="show-more-btn" type="button" data-alerts-action="show-more">Show ${nextBatch} more alerts <span class="show-more-count">(${remaining} remaining)</span></button></div>`;
      } else {
        paginationHTML = `<div class="paginated-list-actions"><button class="show-more-btn show-less-btn" type="button" data-alerts-action="show-less">Show less</button></div>`;
      }
    }

    feed.innerHTML = alertsHTML + paginationHTML;

    const btn = feed.querySelector('[data-alerts-action]');
    if (btn) {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('data-alerts-action') === 'show-more') {
          alertsShownCount = Math.min(alertsShownCount + ALERTS_STEP_SIZE, total);
        } else {
          alertsShownCount = ALERTS_INITIAL_COUNT;
          feed.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        renderAlerts();
      });
    }
  }

  // Category filter buttons
  document.querySelectorAll('.alert-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.alert-filter').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentCategory = btn.dataset.category;
      renderAlerts(true);
    });
  });

  // Critical only checkbox
  document.getElementById('critical-only')?.addEventListener('change', (e) => {
    criticalOnly = e.target.checked;
    renderAlerts(true);
  });

  renderAlerts();
}

// ═══════════════════════════════════════════════════════
// INTELLIGENCE HUB (Tab Switching)
// ═══════════════════════════════════════════════════════
function initIntelligenceHub() {
  const tabs = document.querySelectorAll('.intel-hub-tab');
  const alertsPanel = document.getElementById('intel-alerts-panel');
  const signalsPanel = document.getElementById('intel-signals-panel');
  const movementsPanel = document.getElementById('intel-movements-panel');
  const communityPanel = document.getElementById('intel-community-panel');

  if (!tabs.length) return;

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      // Update active state
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      // Show/hide panels
      const intel = tab.dataset.intel;
      if (alertsPanel) alertsPanel.style.display = intel === 'alerts' ? 'block' : 'none';
      if (signalsPanel) signalsPanel.style.display = intel === 'signals' ? 'block' : 'none';
      if (movementsPanel) movementsPanel.style.display = intel === 'movements' ? 'block' : 'none';
      if (communityPanel) communityPanel.style.display = intel === 'community' ? 'block' : 'none';
    });
  });

  // Populate Community & Regulatory panel
  populateCommunityPanel();
}

function populateCommunityPanel() {
  // HN Buzz feed
  const hnFeed = document.getElementById('hn-buzz-feed');
  if (hnFeed && typeof HN_BUZZ !== 'undefined' && HN_BUZZ.length > 0) {
    hnFeed.innerHTML = HN_BUZZ.slice(0, 10).map(h => `
      <a href="https://news.ycombinator.com/item?id=${h.id}" target="_blank" rel="noopener"
         style="display:block;padding:10px 12px;background:var(--bg-secondary);border-radius:8px;border:1px solid var(--border);text-decoration:none;transition:border-color 0.2s;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <span style="font-size:12px;font-weight:700;color:var(--accent);min-width:40px;">${h.score} pts</span>
          <span style="font-size:11px;color:var(--text-muted);">${h.comments} comments</span>
          ${h.companies ? `<span style="font-size:10px;padding:2px 6px;border-radius:4px;background:var(--accent)15;color:var(--accent);font-weight:600;">${h.companies}</span>` : ''}
        </div>
        <div style="font-size:13px;color:var(--text-primary);line-height:1.4;">${(h.title || '').substring(0, 100)}</div>
        <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">${h.date || ''}</div>
      </a>
    `).join('');
  } else if (hnFeed) {
    hnFeed.innerHTML = '<p style="color:var(--text-muted);font-size:13px;">No Hacker News data available</p>';
  }

  // Federal Register + Press Releases feed
  const regFeed = document.getElementById('regulatory-press-feed');
  if (!regFeed) return;

  const items = [];

  // Add Federal Register docs
  if (typeof FEDERAL_REGISTER !== 'undefined') {
    FEDERAL_REGISTER.slice(0, 6).forEach(d => {
      const typeColors = { Rule: '#22c55e', 'Proposed Rule': '#f59e0b', Notice: '#60a5fa' };
      const color = typeColors[d.type] || '#6b7280';
      items.push({
        date: d.date || '',
        html: `
          <a href="https://www.federalregister.gov/documents/${d.docNum}" target="_blank" rel="noopener"
             style="display:block;padding:10px 12px;background:var(--bg-secondary);border-radius:8px;border:1px solid var(--border);text-decoration:none;">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="font-size:10px;padding:2px 6px;border-radius:4px;background:${color}15;color:${color};font-weight:600;">${d.type || ''}</span>
              <span style="font-size:10px;color:var(--text-muted);">${d.date || ''}</span>
            </div>
            <div style="font-size:12px;color:var(--text-primary);line-height:1.4;">${(d.title || '').substring(0, 90)}</div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">${d.agencies || ''}</div>
          </a>
        `
      });
    });
  }

  // Add Press Releases
  if (typeof PRESS_RELEASES !== 'undefined') {
    PRESS_RELEASES.slice(0, 5).forEach(p => {
      items.push({
        date: p.date || '',
        html: `
          <div style="display:block;padding:10px 12px;background:var(--bg-secondary);border-radius:8px;border:1px solid var(--border);">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="font-size:10px;padding:2px 6px;border-radius:4px;background:#8b5cf615;color:#8b5cf6;font-weight:600;">PR</span>
              ${p.companies ? `<span style="font-size:10px;color:var(--text-muted);">${p.companies}</span>` : ''}
            </div>
            <div style="font-size:12px;color:var(--text-primary);line-height:1.4;">${(p.title || '').substring(0, 90)}</div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">${p.source || ''}</div>
          </div>
        `
      });
    });
  }

  if (items.length > 0) {
    // Interleave by date
    items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    regFeed.innerHTML = items.slice(0, 10).map(i => i.html).join('');
  } else {
    regFeed.innerHTML = '<p style="color:var(--text-muted);font-size:13px;">No regulatory or press data available</p>';
  }
}

// ═══════════════════════════════════════════════════════
// PREDICTIVE SCORING
// ═══════════════════════════════════════════════════════
function initPredictiveScoring() {
  if (typeof PREDICTIVE_SCORES === 'undefined') return;

  const content = document.getElementById('predictive-content');
  if (!content) return;

  let currentTab = 'ipo';

  function getScoreClass(score) {
    if (score >= 80) return 'very-high';
    if (score >= 60) return 'high';
    if (score >= 40) return 'medium';
    if (score >= 20) return 'low';
    return 'very-low';
  }

  function getRiskClass(score) {
    if (score <= 20) return 'risk-very-low';
    if (score <= 40) return 'risk-low';
    if (score <= 60) return 'risk-moderate';
    if (score <= 80) return 'risk-elevated';
    return 'risk-high';
  }

  function renderIPOReadiness() {
    const companies = Object.entries(PREDICTIVE_SCORES.ipoReadiness.companies)
      .sort((a, b) => b[1].score - a[1].score);

    return `
      <div class="predictive-grid">
        ${companies.map(([name, data]) => {
          const factors = Object.entries(data.factors).slice(0, 6);
          return `
            <div class="predictive-card">
              <div class="predictive-header">
                <div class="predictive-company">${name}</div>
                <div class="predictive-score">
                  <div class="score-circle ${getScoreClass(data.score)}">${data.score}</div>
                  <div class="score-trend ${data.trend}">${data.trend === 'up' ? '↑ Rising' : data.trend === 'down' ? '↓ Falling' : '→ Stable'}</div>
                </div>
              </div>

              <div class="predictive-factors">
                ${factors.map(([factor, value]) => `
                  <div class="factor-row">
                    <span class="factor-name">${factor.replace(/([A-Z])/g, ' $1').trim()}</span>
                    <div class="factor-bar"><div class="factor-fill" style="width: ${value}%"></div></div>
                    <span class="factor-value">${value}</span>
                  </div>
                `).join('')}
              </div>

              <div class="predictive-analysis">${data.analysis}</div>

              <div class="predictive-footer">
                <span>Updated: ${data.lastUpdated}</span>
                <span>IPO Readiness Score</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderMATargets() {
    const companies = Object.entries(PREDICTIVE_SCORES.maTarget.companies)
      .sort((a, b) => b[1].score - a[1].score);

    return `
      <div class="predictive-grid">
        ${companies.map(([name, data]) => {
          const acquirers = (data.potentialAcquirers || []).map(a =>
            `<span class="acquirer-tag">${a}</span>`
          ).join('');

          return `
            <div class="predictive-card">
              <div class="predictive-header">
                <div class="predictive-company">${name}</div>
                <div class="predictive-score">
                  <div class="score-circle ${getScoreClass(data.score)}">${data.score}</div>
                  <div class="score-trend ${data.trend}">${data.trend === 'up' ? '↑ Rising' : data.trend === 'down' ? '↓ Falling' : '→ Stable'}</div>
                </div>
              </div>

              <div style="margin-bottom: 16px;">
                <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 8px;">Potential Acquirers:</div>
                <div class="acquirer-list">${acquirers}</div>
              </div>

              <div class="predictive-analysis">${data.analysis}</div>

              <div class="predictive-footer">
                <span>Updated: ${data.lastUpdated}</span>
                <span>M&A Target Score</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderFailureRisk() {
    const companies = Object.entries(PREDICTIVE_SCORES.failureRisk.companies)
      .sort((a, b) => b[1].score - a[1].score);

    return `
      <div class="predictive-grid">
        ${companies.map(([name, data]) => {
          const riskLevel = data.score <= 20 ? 'Very Low' :
                           data.score <= 40 ? 'Low' :
                           data.score <= 60 ? 'Moderate' :
                           data.score <= 80 ? 'Elevated' : 'High';

          return `
            <div class="predictive-card">
              <div class="predictive-header">
                <div class="predictive-company">${name}</div>
                <div class="predictive-score">
                  <div class="score-circle ${getScoreClass(100 - data.score)}">${data.score}</div>
                  <div class="score-trend ${data.trend === 'up' ? 'down' : data.trend === 'down' ? 'up' : 'stable'}">
                    ${data.trend === 'up' ? '↑ Increasing' : data.trend === 'down' ? '↓ Decreasing' : '→ Stable'}
                  </div>
                </div>
              </div>

              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding: 12px; background: var(--bg-tertiary); border-radius: var(--radius-sm);">
                <div>
                  <div style="font-size: 11px; color: var(--text-muted);">RISK LEVEL</div>
                  <div class="${getRiskClass(data.score)}" style="font-size: 16px; font-weight: 600;">${riskLevel}</div>
                </div>
                <div style="text-align: right;">
                  <div style="font-size: 11px; color: var(--text-muted);">RUNWAY</div>
                  <div style="font-size: 16px; font-weight: 600; color: var(--text-primary);">${data.runway}</div>
                </div>
              </div>

              <div class="predictive-analysis">${data.analysis}</div>

              <div class="predictive-footer">
                <span>Updated: ${data.lastUpdated}</span>
                <span>Failure Risk Score</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderNextRound() {
    const predictions = Object.entries(PREDICTIVE_SCORES.nextRound.predictions)
      .sort((a, b) => b[1].confidence - a[1].confidence);

    return `
      <div class="predictive-grid">
        ${predictions.map(([name, data]) => {
          const confClass = data.confidence >= 70 ? 'high' : data.confidence >= 50 ? 'medium' : 'low';
          const investors = (data.likelyInvestors || []).slice(0, 3).map(i =>
            `<span class="holder-tag">${i}</span>`
          ).join('');

          return `
            <div class="predictive-card">
              <div class="predictive-header">
                <div class="predictive-company">${name}</div>
                <div class="predictive-score">
                  <span class="confidence-badge ${confClass}">${data.confidence}% Confidence</span>
                </div>
              </div>

              <div class="prediction-highlight">
                <div class="prediction-item">
                  <div class="label">Timing</div>
                  <div class="value">${data.predictedTiming}</div>
                </div>
                <div class="prediction-item">
                  <div class="label">Size</div>
                  <div class="value">${data.predictedSize}</div>
                </div>
                <div class="prediction-item">
                  <div class="label">Valuation</div>
                  <div class="value">${data.predictedValuation}</div>
                </div>
              </div>

              <div style="margin-bottom: 16px;">
                <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 8px;">Likely Investors:</div>
                <div class="secondary-holders">${investors}</div>
              </div>

              <div class="predictive-analysis"><strong>Catalyst:</strong> ${data.catalyst}</div>

              <div class="predictive-footer">
                <span>Updated: ${data.lastUpdated}</span>
                <span>Next Round Prediction</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderDealFlowSignals() {
    if (typeof DEAL_FLOW_SIGNALS === 'undefined') {
      return '<div style="text-align: center; padding: 40px; color: var(--text-muted);">Deal flow data loading...</div>';
    }

    const sorted = [...DEAL_FLOW_SIGNALS].sort((a, b) => b.probability - a.probability);

    return `
      <div class="deal-flow-explainer" style="background: var(--bg-tertiary); padding: 16px; border-radius: var(--radius); margin-bottom: 24px;">
        <p><strong>Deal Flow Signals:</strong> Pre-raise indicators predicting which companies will raise in the next 6 months. Based on hiring patterns, runway estimates, milestone achievements, and investor activity.</p>
      </div>
      <div class="predictive-grid">
        ${sorted.map(d => {
          const probColor = d.probability >= 80 ? '#22c55e' : d.probability >= 60 ? '#60a5fa' : '#f59e0b';
          return `
            <div class="predictive-card deal-flow-card">
              <div class="predictive-header">
                <div class="predictive-company" onclick="openCompanyModal('${d.company.replace(/'/g, "\\'")}')" style="cursor: pointer;">${d.company}</div>
                <div class="deal-prob-badge" style="background: ${probColor}">
                  <span class="deal-prob-num">${d.probability}%</span>
                  <span class="deal-prob-label">Probability</span>
                </div>
              </div>
              <div class="deal-prediction-row">
                <div class="deal-pred-item">
                  <span class="deal-pred-label">Round</span>
                  <span class="deal-pred-value">${d.expectedRound}</span>
                </div>
                <div class="deal-pred-item">
                  <span class="deal-pred-label">Amount</span>
                  <span class="deal-pred-value">${d.expectedAmount}</span>
                </div>
                <div class="deal-pred-item">
                  <span class="deal-pred-label">Timing</span>
                  <span class="deal-pred-value">${d.expectedTiming}</span>
                </div>
              </div>
              <div class="deal-signals">
                <div class="deal-signals-label">Signal Breakdown:</div>
                ${d.signals.map(s => `
                  <div class="deal-signal-row">
                    <span class="deal-signal-type">${s.type}</span>
                    <span class="deal-signal-desc">${s.description}</span>
                    <div class="deal-signal-weight">
                      <div class="deal-signal-bar" style="width: ${s.weight}%"></div>
                    </div>
                  </div>
                `).join('')}
              </div>
              <div class="deal-leads">
                <span class="deal-leads-label">Potential Leads:</span>
                ${d.potentialLeads.map(l => `<span class="deal-lead-tag">${l}</span>`).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderMAComps() {
    if (typeof MA_COMPS === 'undefined') {
      return '<div style="text-align: center; padding: 40px; color: var(--text-muted);">M&A comps data loading...</div>';
    }

    // Round 7m: merge curated comps with auto-extracted ones from news/press/SEC.
    // Auto comps use `ev` instead of `dealValue/evRevenue`; normalize the shape
    // so the same row template works for both.
    var autoRaw = getAutoGlobal('MA_COMPS_AUTO') || [];
    var autoAdapted = autoRaw.map(function(c) {
      return {
        target: c.target,
        acquirer: c.acquirer,
        sector: c.sector,
        year: c.year,
        dealValue: c.ev || c.dealValue || '',
        evRevenue: c.evRevenue || 'N/A',
        evFunding: c.evFunding || 'N/A',
        type: c.type || 'Announced',
        notes: c.notes || '',
        source: c.source || '',
        url: c.url || '',
        autoGenerated: true
      };
    });
    var merged = (typeof mergeAuto === 'function')
      ? mergeAuto(MA_COMPS, autoAdapted, function(x) { return x && (x.target || '').toLowerCase() + '|' + (x.acquirer || '').toLowerCase(); })
      : MA_COMPS;

    return `
      <div class="ma-comps-explainer" style="background: var(--bg-tertiary); padding: 16px; border-radius: var(--radius); margin-bottom: 24px;">
        <p><strong>M&A Comparables:</strong> Historical acquisition data for valuation benchmarking. EV/Revenue and EV/Funding multiples help assess fair value for acquisition targets.</p>
      </div>
      <div class="ma-comps-table-wrapper">
        <table class="ma-comps-table">
          <thead>
            <tr>
              <th>Target</th>
              <th>Acquirer</th>
              <th>Sector</th>
              <th>Year</th>
              <th>Deal Value</th>
              <th>EV/Rev</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            ${merged.map(c => {
              const typeClass = c.type === 'Completed' ? 'comp-completed' : c.type === 'Rumored' ? 'comp-rumored' : 'comp-pending';
              return `
                <tr class="${typeClass}">
                  <td class="comp-target">${c.target}</td>
                  <td class="comp-acquirer">${c.acquirer}</td>
                  <td class="comp-sector">${c.sector}</td>
                  <td>${c.year}</td>
                  <td class="comp-value">${c.dealValue || 'N/A'}</td>
                  <td class="comp-multiple">${c.evRevenue !== 'N/A' ? c.evRevenue + 'x' : 'N/A'}</td>
                  <td><span class="comp-type-badge ${typeClass}">${c.type}</span></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="ma-comps-summary" style="margin-top: 24px; padding: 20px; background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius);">
        <h4 style="margin-bottom: 12px; color: var(--text-primary);">Sector Multiples Summary</h4>
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;">
          <div>
            <div style="font-size: 12px; color: var(--text-muted);">Defense & Security</div>
            <div style="font-size: 20px; font-weight: 700; color: var(--accent);">5-15x Revenue</div>
          </div>
          <div>
            <div style="font-size: 12px; color: var(--text-muted);">Space & Aerospace</div>
            <div style="font-size: 20px; font-weight: 700; color: var(--accent);">2-5x Revenue</div>
          </div>
          <div>
            <div style="font-size: 12px; color: var(--text-muted);">AI & Software</div>
            <div style="font-size: 20px; font-weight: 700; color: var(--accent);">10-20x Revenue</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderScoreChanges() {
    const allMovers = [];

    // Gather from IPO Readiness
    if (PREDICTIVE_SCORES.ipoReadiness && PREDICTIVE_SCORES.ipoReadiness.companies) {
      Object.entries(PREDICTIVE_SCORES.ipoReadiness.companies).forEach(([name, data]) => {
        const changeScore = Math.abs(data.score - 50) * (data.trend === 'up' ? 1.2 : data.trend === 'down' ? 1.2 : 0.8);
        allMovers.push({ name, category: 'IPO Readiness', score: data.score, trend: data.trend, analysis: data.analysis, changeScore });
      });
    }

    // Gather from M&A Targets
    if (PREDICTIVE_SCORES.maTarget && PREDICTIVE_SCORES.maTarget.companies) {
      Object.entries(PREDICTIVE_SCORES.maTarget.companies).forEach(([name, data]) => {
        const changeScore = Math.abs(data.score - 50) * (data.trend === 'up' ? 1.2 : data.trend === 'down' ? 1.2 : 0.8);
        allMovers.push({ name, category: 'M&A Target', score: data.score, trend: data.trend, analysis: data.analysis, changeScore });
      });
    }

    // Gather from Failure Risk
    if (PREDICTIVE_SCORES.failureRisk && PREDICTIVE_SCORES.failureRisk.companies) {
      Object.entries(PREDICTIVE_SCORES.failureRisk.companies).forEach(([name, data]) => {
        const changeScore = Math.abs(data.score - 50) * (data.trend === 'up' ? 1.2 : data.trend === 'down' ? 1.2 : 0.8);
        allMovers.push({ name, category: 'Failure Risk', score: data.score, trend: data.trend, analysis: data.analysis, changeScore });
      });
    }

    // Sort by changeScore descending
    allMovers.sort((a, b) => b.changeScore - a.changeScore);

    return `
      <div class="predictive-grid">
        ${allMovers.map(item => {
          const trendArrow = item.trend === 'up' ? '↑' : item.trend === 'down' ? '↓' : '→';
          const trendLabel = item.trend === 'up' ? 'Rising' : item.trend === 'down' ? 'Falling' : 'Stable';
          const badge = item.changeScore > 40 ? '<span class="change-badge hot">🔥 Hot Mover</span>' : item.changeScore < 20 ? '<span class="change-badge steady">📊 Steady</span>' : '<span class="change-badge moderate">📈 Notable</span>';
          const categoryClass = item.category === 'IPO Readiness' ? 'cat-ipo' : item.category === 'M&A Target' ? 'cat-ma' : 'cat-risk';

          return `
            <div class="predictive-card">
              <div class="predictive-header">
                <div>
                  <div class="predictive-company">${item.name}</div>
                  <span class="change-category ${categoryClass}">${item.category}</span>
                  ${badge}
                </div>
                <div class="predictive-score">
                  <div class="score-circle ${getScoreClass(item.score)}">${item.score}</div>
                  <div class="score-trend ${item.trend}">${trendArrow} ${trendLabel}</div>
                </div>
              </div>
              <div class="predictive-analysis">
                <p>${item.analysis || 'No analysis available.'}</p>
              </div>
              <div class="change-score-bar">
                <div class="change-score-label">Movement Score</div>
                <div class="change-score-track">
                  <div class="change-score-fill" style="width: ${Math.min(item.changeScore, 60) / 60 * 100}%"></div>
                </div>
                <div class="change-score-value">${item.changeScore.toFixed(1)}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  const PREDICTIVE_INITIAL = 20;

  function renderTab() {
    switch (currentTab) {
      case 'ipo':
        content.innerHTML = renderIPOReadiness();
        break;
      case 'ma':
        content.innerHTML = renderMATargets();
        break;
      case 'ma-comps':
        content.innerHTML = renderMAComps();
        break;
      case 'deal-flow':
        content.innerHTML = renderDealFlowSignals();
        break;
      case 'risk':
        content.innerHTML = renderFailureRisk();
        break;
      case 'next-round':
        content.innerHTML = renderNextRound();
        break;
      case 'changes':
        content.innerHTML = renderScoreChanges();
        break;
    }

    // Limit cards to top 20 with a "Show All" expand button
    const grid = content.querySelector('.predictive-grid');
    if (grid) {
      const cards = grid.querySelectorAll('.predictive-card');
      if (cards.length > PREDICTIVE_INITIAL) {
        cards.forEach((card, i) => {
          if (i >= PREDICTIVE_INITIAL) card.style.display = 'none';
        });
        // Remove any existing expand button
        const existingBtn = content.querySelector('.predictive-expand-btn');
        if (existingBtn) existingBtn.remove();

        const btn = document.createElement('button');
        btn.className = 'show-more-btn predictive-expand-btn';
        btn.innerHTML = `Show All ${cards.length} Companies <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>`;
        btn.addEventListener('click', () => {
          cards.forEach(card => card.style.display = '');
          btn.remove();
        });
        grid.parentNode.insertBefore(btn, grid.nextSibling);
      }
    }
  }

  // Tab switching
  document.querySelectorAll('.predictive-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.predictive-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentTab = tab.dataset.tab;
      renderTab();
    });
  });

  renderTab();
}

// ═══════════════════════════════════════════════════════
// PHASE 2: INTERACTIVE NETWORK GRAPH (D3.js)
// ═══════════════════════════════════════════════════════

// Auto-generate network data from COMPANIES, VC_FIRMS, DEAL_TRACKER
function generateNetworkData() {
  const nodes = [];
  const edges = [];
  const nodeIds = new Set();

  // Sector color mapping for clustering
  const sectorColors = {
    'defense': '#ff6b35', 'space': '#60a5fa', 'ai': '#8b5cf6',
    'robotics': '#f59e0b', 'nuclear': '#10b981', 'climate': '#06b6d4',
    'biotech': '#ec4899', 'autonomous': '#f97316', 'quantum': '#6366f1',
    'chips': '#22c55e', 'manufacturing': '#eab308'
  };

  // 1. Add ALL company nodes from COMPANIES array
  // Previously capped at 200 for performance; expanding to all to make the graph comprehensive.
  // Performance is fine with D3 for 700+ nodes when isolated (no-edge) nodes get filtered out
  // at the end and degree-based filtering in the UI lets users focus.
  if (typeof COMPANIES !== 'undefined') {
    COMPANIES.forEach(c => {
      const nodeId = `company-${c.name}`;
      if (!nodeIds.has(nodeId)) {
        nodes.push({
          id: nodeId,
          label: c.name,
          type: 'company',
          sector: c.sector,
          sectorColor: sectorColors[c.sector] || '#666'
        });
        nodeIds.add(nodeId);
      }
    });
  }

  // 2. Add investor nodes from VC_FIRMS
  if (typeof VC_FIRMS !== 'undefined') {
    VC_FIRMS.forEach(vc => {
      const nodeId = `investor-${vc.shortName}`;
      if (!nodeIds.has(nodeId)) {
        nodes.push({
          id: nodeId,
          label: vc.shortName,
          type: 'investor',
          aum: vc.aum,
          investmentCount: vc.portfolioCompanies.length
        });
        nodeIds.add(nodeId);
      }

      // Add investment edges from portfolio
      vc.portfolioCompanies.forEach(companyName => {
        const companyNodeId = `company-${companyName}`;
        if (nodeIds.has(companyNodeId)) {
          edges.push({
            source: nodeId,
            target: companyNodeId,
            type: 'investment',
            detail: 'Portfolio company'
          });
        }
      });
    });
  }

  // 3. Add investment edges from DEAL_TRACKER
  if (typeof DEAL_TRACKER !== 'undefined') {
    DEAL_TRACKER.forEach(deal => {
      const investorId = `investor-${deal.investor}`;
      const companyId = `company-${deal.company}`;

      // Add investor node if not exists (for investors not in VC_FIRMS)
      if (!nodeIds.has(investorId)) {
        nodes.push({
          id: investorId,
          label: deal.investor,
          type: 'investor',
          investmentCount: DEAL_TRACKER.filter(d => d.investor === deal.investor).length
        });
        nodeIds.add(investorId);
      }

      // Add company node if not exists
      if (!nodeIds.has(companyId)) {
        const company = typeof COMPANIES !== 'undefined' ? COMPANIES.find(c => c.name === deal.company) : null;
        nodes.push({
          id: companyId,
          label: deal.company,
          type: 'company',
          sector: company?.sector || 'unknown',
          sectorColor: sectorColors[company?.sector] || '#666'
        });
        nodeIds.add(companyId);
      }

      // Add investment edge (avoid duplicates)
      const existingEdge = edges.find(e => e.source === investorId && e.target === companyId);
      if (!existingEdge) {
        edges.push({
          source: investorId,
          target: companyId,
          type: 'investment',
          detail: `${deal.round} - ${deal.amount}`
        });
      }
    });
  }

  // 3b. Also enrich from FUNDING_TRACKER lead investors (more comprehensive)
  if (typeof FUNDING_TRACKER !== 'undefined' && Array.isArray(FUNDING_TRACKER)) {
    FUNDING_TRACKER.forEach(round => {
      const leads = Array.isArray(round.leadInvestors) ? round.leadInvestors : [];
      leads.forEach(inv => {
        if (!inv || inv.toLowerCase() === 'undisclosed' || inv.toLowerCase() === 'unknown') return;
        const investorId = `investor-${inv}`;
        const companyId = `company-${round.company}`;

        if (!nodeIds.has(companyId)) {
          // Add company node if missing (shouldn't happen since we now add all COMPANIES above)
          const company = typeof COMPANIES !== 'undefined' ? COMPANIES.find(c => c.name === round.company) : null;
          nodes.push({
            id: companyId,
            label: round.company,
            type: 'company',
            sector: company?.sector || 'unknown',
            sectorColor: sectorColors[company?.sector] || '#666'
          });
          nodeIds.add(companyId);
        }
        if (!nodeIds.has(investorId)) {
          nodes.push({
            id: investorId,
            label: inv,
            type: 'investor',
            investmentCount: 1
          });
          nodeIds.add(investorId);
        }

        const existingEdge = edges.find(e => e.source === investorId && e.target === companyId);
        if (!existingEdge) {
          edges.push({
            source: investorId,
            target: companyId,
            type: 'investment',
            detail: `${round.lastRound || ''} ${round.lastRoundAmount || ''}`.trim()
          });
        }
      });
    });
  }

  // 4. Add co-investment edges between VCs that share portfolio companies
  if (typeof VC_FIRMS !== 'undefined') {
    for (let i = 0; i < VC_FIRMS.length; i++) {
      for (let j = i + 1; j < VC_FIRMS.length; j++) {
        const shared = VC_FIRMS[i].portfolioCompanies.filter(c =>
          VC_FIRMS[j].portfolioCompanies.includes(c)
        );
        if (shared.length >= 2) { // Only show strong co-investment relationships
          edges.push({
            source: `investor-${VC_FIRMS[i].shortName}`,
            target: `investor-${VC_FIRMS[j].shortName}`,
            type: 'co-investor',
            detail: `${shared.length} shared investments`,
            weight: shared.length
          });
        }
      }
    }
  }

  // 5. Add founder/people nodes and connections (from NETWORK_GRAPH if available)
  if (typeof NETWORK_GRAPH !== 'undefined') {
    NETWORK_GRAPH.nodes.filter(n => n.type === 'person').forEach(person => {
      if (!nodeIds.has(person.id)) {
        nodes.push(person);
        nodeIds.add(person.id);
      }
    });

    // Add founder/mafia edges
    NETWORK_GRAPH.edges.filter(e => e.type === 'founder' || e.type === 'mafia').forEach(edge => {
      if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) {
        edges.push(edge);
      }
    });
  }

  // 5b. Round 7m: add competitor/thesis edges from NETWORK_GRAPH_AUTO
  //     (ids there are bare company names, e.g. "Anduril Industries"; our
  //     company-node ids are prefixed "company-<name>"). Only add edges
  //     whose endpoints we already have as company nodes.
  const autoGraph = getAutoGlobal('NETWORK_GRAPH_AUTO');
  if (autoGraph && Array.isArray(autoGraph.edges)) {
    autoGraph.edges.forEach(e => {
      if (!e || !e.src || !e.dst) return;
      if (e.type !== 'competitor' && e.type !== 'thesis') return;
      const srcId = 'company-' + e.src;
      const tgtId = 'company-' + e.dst;
      if (!nodeIds.has(srcId) || !nodeIds.has(tgtId)) return;
      // Dedupe against existing edges in either direction
      const dup = edges.find(x => (x.source === srcId && x.target === tgtId) || (x.source === tgtId && x.target === srcId));
      if (dup) return;
      edges.push({
        source: srcId,
        target: tgtId,
        type: e.type,
        detail: e.type === 'thesis' ? ('Shared thesis: ' + (e.cluster || '')) : 'Competitors'
      });
    });
  }

  // Remove isolated nodes (no connections) — every node must have at least one edge
  const connectedIds = new Set();
  edges.forEach(e => {
    const srcId = typeof e.source === 'object' ? e.source.id : e.source;
    const tgtId = typeof e.target === 'object' ? e.target.id : e.target;
    connectedIds.add(srcId);
    connectedIds.add(tgtId);
  });
  const filteredNodes = nodes.filter(n => connectedIds.has(n.id));

  return { nodes: filteredNodes, edges };
}

// ─── COMPETITIVE BATTLEFIELD MAP ───
function initBattlefieldMap() {
  if (typeof d3 === 'undefined' || typeof COMPANIES === 'undefined') return;
  const canvas = document.getElementById('battlefield-canvas');
  const select = document.getElementById('battlefield-company');
  const detailDiv = document.getElementById('battlefield-detail');
  if (!canvas || !select) return;

  // Populate company select
  const sorted = [...COMPANIES].sort((a, b) => a.name.localeCompare(b.name));
  sorted.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.name;
    opt.textContent = c.name;
    select.appendChild(opt);
  });

  // Compute overlap edges
  function computeEdges(centerName) {
    const center = COMPANIES.find(c => c.name === centerName);
    if (!center) return { nodes: [], links: [] };

    const dims = {};
    document.querySelectorAll('.bf-dim:checked').forEach(cb => { dims[cb.value] = true; });

    const competitors = {};

    COMPANIES.forEach(other => {
      if (other.name === centerName) return;
      let overlap = 0;
      const reasons = [];

      // Investor overlap
      if (dims.investors && center.investors && other.investors) {
        const shared = center.investors.filter(i => other.investors.includes(i));
        if (shared.length > 0) {
          overlap += shared.length * 2;
          reasons.push({ dim: 'investors', detail: shared.join(', '), color: '#f59e0b' });
        }
      }

      // Thesis cluster overlap
      if (dims.thesis && center.thesisCluster && other.thesisCluster &&
          center.thesisCluster === other.thesisCluster) {
        overlap += 3;
        reasons.push({ dim: 'thesis', detail: center.thesisCluster, color: '#8b5cf6' });
      }

      // Same sector
      if (dims.sector && center.sector && other.sector && center.sector === other.sector) {
        overlap += 2;
        reasons.push({ dim: 'sector', detail: center.sector, color: '#60a5fa' });
      }

      // Patent area overlap
      if (dims.patents && typeof PATENT_INTEL !== 'undefined') {
        const cp = PATENT_INTEL.find(p => p.company === centerName);
        const op = PATENT_INTEL.find(p => p.company === other.name);
        if (cp && op && cp.keyAreas && op.keyAreas) {
          const shared = cp.keyAreas.filter(a => op.keyAreas.some(b => b.toLowerCase().includes(a.toLowerCase().split(' ')[0])));
          if (shared.length > 0) {
            overlap += shared.length;
            reasons.push({ dim: 'patents', detail: shared.join(', '), color: '#22c55e' });
          }
        }
      }

      if (overlap > 0) {
        competitors[other.name] = { overlap, reasons };
      }
    });

    // Sort by overlap and take top 15
    const top = Object.entries(competitors)
      .sort((a, b) => b[1].overlap - a[1].overlap)
      .slice(0, 15);

    const nodes = [{ id: centerName, group: 'center', score: center.scores?.composite || 50 }];
    const links = [];

    top.forEach(([name, data]) => {
      const co = COMPANIES.find(c => c.name === name);
      nodes.push({
        id: name,
        group: 'competitor',
        score: co?.scores?.composite || 50,
        overlap: data.overlap,
        reasons: data.reasons
      });
      links.push({
        source: centerName,
        target: name,
        value: data.overlap,
        reasons: data.reasons,
        color: data.reasons[0]?.color || '#666'
      });
    });

    return { nodes, links };
  }

  function renderGraph(centerName) {
    canvas.innerHTML = '';
    if (!centerName) {
      canvas.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-muted);font-size:15px;">Select a company to see its competitive landscape</div>';
      detailDiv.innerHTML = '';
      return;
    }

    const { nodes, links } = computeEdges(centerName);
    if (nodes.length <= 1) {
      canvas.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-muted);font-size:15px;">No competitive overlaps found for the selected dimensions</div>';
      return;
    }

    const width = canvas.clientWidth;
    const height = canvas.clientHeight || 500;

    const svg = d3.select(canvas)
      .append('svg')
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`);

    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(d => 180 - d.value * 8))
      .force('charge', d3.forceManyBody().strength(-400))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(30));

    // Draw links
    const link = svg.append('g')
      .selectAll('line')
      .data(links)
      .enter().append('line')
      .attr('stroke', d => d.color)
      .attr('stroke-opacity', 0.6)
      .attr('stroke-width', d => Math.min(d.value * 1.5, 8));

    // Draw nodes
    const node = svg.append('g')
      .selectAll('g')
      .data(nodes)
      .enter().append('g')
      .attr('cursor', 'pointer')
      .call(d3.drag()
        .on('start', (event, d) => { if (!event.active) simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
        .on('end', (event, d) => { if (!event.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; })
      );

    node.append('circle')
      .attr('r', d => d.group === 'center' ? 24 : 14 + (d.overlap || 0))
      .attr('fill', d => d.group === 'center' ? '#FF6B2C' : '#1a1a2e')
      .attr('stroke', d => d.group === 'center' ? '#FF8147' : (d.reasons?.[0]?.color || '#666'))
      .attr('stroke-width', d => d.group === 'center' ? 3 : 2);

    node.append('text')
      .text(d => d.id.length > 12 ? d.id.substring(0, 11) + '...' : d.id)
      .attr('text-anchor', 'middle')
      .attr('dy', d => d.group === 'center' ? 36 : (18 + (d.overlap || 0)))
      .attr('fill', d => d.group === 'center' ? '#FF6B2C' : 'var(--text-secondary)')
      .attr('font-size', d => d.group === 'center' ? '13px' : '11px')
      .attr('font-weight', d => d.group === 'center' ? '700' : '500');

    // Click to show details
    node.on('click', (event, d) => {
      if (d.group === 'competitor' && d.reasons) {
        detailDiv.innerHTML = `
          <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);padding:16px;">
            <h4 style="font-size:15px;color:var(--text-primary);margin-bottom:8px;">${centerName} vs ${d.id}</h4>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${d.reasons.map(r => `<span style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;background:${r.color}15;color:${r.color};border:1px solid ${r.color}30;border-radius:6px;font-size:12px;font-weight:600;">${r.dim}: ${r.detail}</span>`).join('')}
            </div>
          </div>`;
      }
    });

    simulation.on('tick', () => {
      link
        .attr('x1', d => d.source.x)
        .attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x)
        .attr('y2', d => d.target.y);
      node.attr('transform', d => `translate(${d.x},${d.y})`);
    });
  }

  // Initial state
  renderGraph('');

  select.addEventListener('change', () => renderGraph(select.value));
  document.querySelectorAll('.bf-dim').forEach(cb => {
    cb.addEventListener('change', () => { if (select.value) renderGraph(select.value); });
  });
}

function initNetworkGraph() {
  if (typeof d3 === 'undefined') return;

  const container = document.getElementById('network-canvas');
  if (!container) return;

  const width = container.clientWidth || 900;
  const height = 600;

  // Clear any existing SVG
  container.innerHTML = '';

  const svg = d3.select(container)
    .append('svg')
    .attr('width', width)
    .attr('height', height)
    .attr('viewBox', [0, 0, width, height]);

  // Zoom container
  const g = svg.append('g');
  svg.call(d3.zoom().scaleExtent([0.2, 5]).on('zoom', (e) => {
    g.attr('transform', e.transform);
  }));

  // Auto-generate nodes and edges from COMPANIES, VC_FIRMS, DEAL_TRACKER
  const { nodes, edges } = generateNetworkData();

  // Build node/edge maps
  const nodeMap = {};
  nodes.forEach(n => { nodeMap[n.id] = { ...n }; });

  // Color scheme
  const typeColors = {
    company: '#FF6B2C',
    investor: '#f59e0b',
    person: '#8b5cf6'
  };

  const edgeColors = {
    investment: 'rgba(245,158,11,0.25)',
    founder: 'rgba(139,92,246,0.3)',
    mafia: 'rgba(255,107,44,0.3)',
    'co-investor': 'rgba(34,197,94,0.15)',
    board: 'rgba(96,165,250,0.25)'
  };

  // Node sizing
  function nodeRadius(d) {
    if (d.type === 'company') return 6 + Math.min((edges.filter(e => e.source.id === d.id || e.target.id === d.id).length) * 0.8, 12);
    if (d.type === 'investor') return 5 + Math.min((edges.filter(e => e.source.id === d.id || e.target.id === d.id).length) * 0.6, 10);
    return 4;
  }

  // Simulation
  const simulation = d3.forceSimulation(nodes)
    .force('link', d3.forceLink(edges).id(d => d.id).distance(d => {
      if (d.type === 'co-investor') return 150;
      if (d.type === 'mafia') return 100;
      return 80;
    }).strength(d => {
      if (d.type === 'co-investor') return 0.1;
      return 0.3;
    }))
    .force('charge', d3.forceManyBody().strength(-120).distanceMax(400))
    .force('center', d3.forceCenter(width / 2, height / 2))
    .force('collision', d3.forceCollide().radius(18))
    .force('x', d3.forceX(width / 2).strength(0.04))
    .force('y', d3.forceY(height / 2).strength(0.04));

  // Draw links
  const link = g.append('g')
    .selectAll('line')
    .data(edges)
    .join('line')
    .attr('class', d => `network-link edge-${d.type}`)
    .attr('stroke', d => edgeColors[d.type] || 'rgba(255,255,255,0.08)')
    .attr('stroke-width', d => d.type === 'co-investor' ? 0.5 : 1);

  // Draw nodes
  const node = g.append('g')
    .selectAll('g')
    .data(nodes)
    .join('g')
    .attr('class', 'network-node')
    .call(d3.drag()
      .on('start', (e, d) => { if (!e.active) simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on('end', (e, d) => { if (!e.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; })
    );

  node.append('circle')
    .attr('r', d => nodeRadius(d))
    .attr('fill', d => typeColors[d.type] || '#666');

  node.append('text')
    .attr('dx', d => nodeRadius(d) + 4)
    .attr('dy', 3)
    .text(d => d.label);

  // Tooltip
  const tooltip = document.getElementById('network-tooltip');

  node.on('mouseover', (e, d) => {
    const connected = new Set();
    edges.forEach(edge => {
      const src = typeof edge.source === 'object' ? edge.source.id : edge.source;
      const tgt = typeof edge.target === 'object' ? edge.target.id : edge.target;
      if (src === d.id) connected.add(tgt);
      if (tgt === d.id) connected.add(src);
    });
    connected.add(d.id);

    node.classed('dimmed', n => !connected.has(n.id));
    node.classed('highlighted', n => n.id === d.id);
    link.classed('dimmed', l => {
      const src = typeof l.source === 'object' ? l.source.id : l.source;
      const tgt = typeof l.target === 'object' ? l.target.id : l.target;
      return !connected.has(src) || !connected.has(tgt);
    });
    link.classed('highlight', l => {
      const src = typeof l.source === 'object' ? l.source.id : l.source;
      const tgt = typeof l.target === 'object' ? l.target.id : l.target;
      return (src === d.id || tgt === d.id);
    });

    const connections = edges.filter(edge => {
      const src = typeof edge.source === 'object' ? edge.source.id : edge.source;
      const tgt = typeof edge.target === 'object' ? edge.target.id : edge.target;
      return src === d.id || tgt === d.id;
    });

    let extra = '';
    if (d.type === 'company' && d.sector) extra = `<div class="tt-detail">Sector: ${d.sector}</div>`;
    if (d.type === 'investor' && d.investmentCount) extra = `<div class="tt-detail">${d.investmentCount} investments in dataset</div>`;
    if (d.type === 'person' && d.role) extra = `<div class="tt-detail">${d.role}${d.affiliation ? ' — ' + d.affiliation : ''}</div>`;

    tooltip.innerHTML = `
      <h5>${d.label}</h5>
      <div class="tt-type">${d.type}</div>
      ${extra}
      <div class="tt-detail">${connections.length} connection${connections.length !== 1 ? 's' : ''}</div>
    `;
    tooltip.style.display = 'block';
  })
  .on('mousemove', (e) => {
    const rect = container.getBoundingClientRect();
    tooltip.style.left = (e.clientX - rect.left + 15) + 'px';
    tooltip.style.top = (e.clientY - rect.top - 10) + 'px';
  })
  .on('mouseout', () => {
    node.classed('dimmed', false).classed('highlighted', false);
    link.classed('dimmed', false).classed('highlight', false);
    tooltip.style.display = 'none';
  })
  .on('click', (e, d) => {
    if (d.type === 'company') {
      const comp = COMPANIES.find(c => d.label.includes(c.name) || c.name.includes(d.label));
      if (comp) openCompanyModal(comp.name);
    }
  });

  // Tick
  simulation.on('tick', () => {
    link
      .attr('x1', d => d.source.x)
      .attr('y1', d => d.source.y)
      .attr('x2', d => d.target.x)
      .attr('y2', d => d.target.y);
    node.attr('transform', d => `translate(${d.x},${d.y})`);
  });

  // Edge type filter
  document.querySelectorAll('.network-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.network-filter').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.edge;
      link.attr('display', d => {
        if (filter === 'all') return 'inline';
        return d.type === filter ? 'inline' : 'none';
      });
    });
  });

  // Search
  const searchInput = document.getElementById('network-search');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      const q = searchInput.value.toLowerCase().trim();
      if (!q) {
        node.classed('dimmed', false).classed('highlighted', false);
        link.classed('dimmed', false);
        return;
      }
      const matches = new Set();
      nodes.forEach(n => {
        if (n.label.toLowerCase().includes(q)) matches.add(n.id);
      });
      if (matches.size === 0) {
        node.classed('dimmed', true).classed('highlighted', false);
        link.classed('dimmed', true);
        return;
      }
      // Also highlight direct connections
      const connected = new Set(matches);
      edges.forEach(edge => {
        const src = typeof edge.source === 'object' ? edge.source.id : edge.source;
        const tgt = typeof edge.target === 'object' ? edge.target.id : edge.target;
        if (matches.has(src)) connected.add(tgt);
        if (matches.has(tgt)) connected.add(src);
      });
      node.classed('dimmed', n => !connected.has(n.id));
      node.classed('highlighted', n => matches.has(n.id));
      link.classed('dimmed', l => {
        const src = typeof l.source === 'object' ? l.source.id : l.source;
        const tgt = typeof l.target === 'object' ? l.target.id : l.target;
        return !connected.has(src) || !connected.has(tgt);
      });
    });
  }

  // Stats
  const statsEl = document.getElementById('network-stats');
  if (statsEl) {
    statsEl.textContent = `${nodes.length} nodes \u00b7 ${edges.length} connections \u00b7 ${nodes.filter(n => n.type === 'company').length} companies \u00b7 ${nodes.filter(n => n.type === 'investor').length} investors \u00b7 ${nodes.filter(n => n.type === 'person').length} people`;
  }

  // Degrees of Separation feature
  initDegreesOfSeparation(nodes, edges, node, link, simulation);

  // Export feature
  const exportBtn = document.getElementById('network-export-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      exportNetworkAsPNG(container);
    });
  }
}

// ─── DEGREES OF SEPARATION ───
function initDegreesOfSeparation(nodes, edges, nodeSelection, linkSelection, simulation) {
  const modal = document.getElementById('degrees-modal');
  const btn = document.getElementById('degrees-btn');
  const closeBtn = document.getElementById('degrees-close-btn');
  const findBtn = document.getElementById('degrees-find-btn');
  const fromInput = document.getElementById('degrees-from');
  const toInput = document.getElementById('degrees-to');
  const resultDiv = document.getElementById('degrees-result');
  const fromList = document.getElementById('degrees-from-list');
  const toList = document.getElementById('degrees-to-list');

  if (!modal || !btn) return;

  // Populate datalists
  const nodeLabels = nodes.map(n => n.label).sort();
  if (fromList && toList) {
    const options = nodeLabels.map(l => `<option value="${l}">`).join('');
    fromList.innerHTML = options;
    toList.innerHTML = options;
  }

  // Open modal
  btn.addEventListener('click', () => {
    modal.style.display = 'flex';
  });

  // Close modal
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      modal.style.display = 'none';
      resultDiv.style.display = 'none';
      // Reset highlighting
      nodeSelection.classed('dimmed', false).classed('highlighted', false).classed('path-node', false);
      linkSelection.classed('dimmed', false).classed('path-edge', false);
    });
  }

  // Find path
  if (findBtn) {
    findBtn.addEventListener('click', () => {
      const fromLabel = fromInput.value.trim();
      const toLabel = toInput.value.trim();

      if (!fromLabel || !toLabel) {
        resultDiv.innerHTML = '<p class="degrees-error">Please enter both entities.</p>';
        resultDiv.style.display = 'block';
        return;
      }

      const fromNode = nodes.find(n => n.label.toLowerCase() === fromLabel.toLowerCase());
      const toNode = nodes.find(n => n.label.toLowerCase() === toLabel.toLowerCase());

      if (!fromNode || !toNode) {
        resultDiv.innerHTML = '<p class="degrees-error">One or both entities not found in the network.</p>';
        resultDiv.style.display = 'block';
        return;
      }

      // BFS to find shortest path
      const path = findShortestPath(fromNode.id, toNode.id, nodes, edges);

      if (!path) {
        resultDiv.innerHTML = `<p class="degrees-error">No path found between ${fromLabel} and ${toLabel}.</p>`;
        resultDiv.style.display = 'block';
        return;
      }

      // Display result
      const nodeMap = {};
      nodes.forEach(n => { nodeMap[n.id] = n; });

      let html = `
        <div class="degrees-success">
          <p class="degrees-count"><strong>${path.length - 1}</strong> degree${path.length - 1 !== 1 ? 's' : ''} of separation</p>
          <div class="degrees-path">
      `;

      path.forEach((nodeId, i) => {
        const n = nodeMap[nodeId];
        const isLast = i === path.length - 1;
        html += `
          <span class="path-node-chip ${n.type}">${n.label}</span>
          ${!isLast ? '<span class="path-arrow">→</span>' : ''}
        `;
      });

      html += '</div></div>';
      resultDiv.innerHTML = html;
      resultDiv.style.display = 'block';

      // Highlight path in graph
      const pathSet = new Set(path);
      nodeSelection.classed('dimmed', n => !pathSet.has(n.id));
      nodeSelection.classed('path-node', n => pathSet.has(n.id));

      // Highlight edges in path
      const pathEdges = new Set();
      for (let i = 0; i < path.length - 1; i++) {
        pathEdges.add(`${path[i]}-${path[i + 1]}`);
        pathEdges.add(`${path[i + 1]}-${path[i]}`);
      }

      linkSelection.classed('dimmed', l => {
        const src = typeof l.source === 'object' ? l.source.id : l.source;
        const tgt = typeof l.target === 'object' ? l.target.id : l.target;
        return !pathEdges.has(`${src}-${tgt}`);
      });
      linkSelection.classed('path-edge', l => {
        const src = typeof l.source === 'object' ? l.source.id : l.source;
        const tgt = typeof l.target === 'object' ? l.target.id : l.target;
        return pathEdges.has(`${src}-${tgt}`);
      });
    });
  }
}

function findShortestPath(startId, endId, nodes, edges) {
  // BFS implementation
  const queue = [[startId]];
  const visited = new Set([startId]);

  // Build adjacency list
  const adj = {};
  nodes.forEach(n => { adj[n.id] = []; });
  edges.forEach(e => {
    const src = typeof e.source === 'object' ? e.source.id : e.source;
    const tgt = typeof e.target === 'object' ? e.target.id : e.target;
    if (adj[src]) adj[src].push(tgt);
    if (adj[tgt]) adj[tgt].push(src);
  });

  while (queue.length > 0) {
    const path = queue.shift();
    const current = path[path.length - 1];

    if (current === endId) {
      return path;
    }

    for (const neighbor of (adj[current] || [])) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push([...path, neighbor]);
      }
    }
  }

  return null; // No path found
}

function exportNetworkAsPNG(container) {
  const svgEl = container.querySelector('svg');
  if (!svgEl) return;

  // Clone SVG and add white background
  const clone = svgEl.cloneNode(true);
  clone.style.backgroundColor = '#1a1a2e';

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = svgEl.clientWidth * 2;
    canvas.height = svgEl.clientHeight * 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(2, 2);
    ctx.drawImage(img, 0, 0);

    canvas.toBlob(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `network-graph-${new Date().toISOString().split('T')[0]}.png`;
      a.click();
      URL.revokeObjectURL(url);
    });
  };
  img.src = url;
}

// ═══════════════════════════════════════════════════════
// PHASE 2: PORTFOLIO BUILDER & SCENARIO SIMULATOR
// ═══════════════════════════════════════════════════════
function initPortfolioBuilder() {
  const listEl = document.getElementById('portfolio-company-list');
  const holdingsEl = document.getElementById('portfolio-holdings');
  const searchInput = document.getElementById('portfolio-search');
  if (!listEl) return;

  let portfolio = [];

  // Try loading portfolio from URL hash
  try {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const p = params.get('portfolio');
    if (p) portfolio = p.split('|').filter(Boolean);
  } catch(e) {}

  // Populate company list
  const sortedCompanies = [...COMPANIES].sort((a, b) => a.name.localeCompare(b.name));

  function renderCompanyList(filter = '') {
    const q = filter.toLowerCase();
    const filtered = q ? sortedCompanies.filter(c => c.name.toLowerCase().includes(q) || (c.sector || '').toLowerCase().includes(q)) : sortedCompanies;
    listEl.innerHTML = filtered.slice(0, 80).map(c => `
      <div class="portfolio-company-item ${portfolio.includes(c.name) ? 'in-portfolio' : ''}" data-name="${c.name.replace(/"/g, '&quot;')}">
        <span>${c.name}</span>
        <span class="pci-sector">${c.sector || ''}</span>
      </div>
    `).join('');

    listEl.querySelectorAll('.portfolio-company-item').forEach(item => {
      item.addEventListener('click', () => {
        const name = item.dataset.name;
        if (portfolio.includes(name)) {
          portfolio = portfolio.filter(n => n !== name);
        } else {
          portfolio.push(name);
        }
        renderCompanyList(searchInput?.value || '');
        renderPortfolio();
      });
    });
  }

  function renderPortfolio() {
    if (portfolio.length === 0) {
      holdingsEl.innerHTML = '<div class="portfolio-empty">Click companies on the left to build your portfolio</div>';
      document.getElementById('portfolio-sector-bars').innerHTML = '';
      document.getElementById('portfolio-stage-bars').innerHTML = '';
      document.getElementById('portfolio-metrics').innerHTML = '';
      document.getElementById('scenario-results').innerHTML = '';
      return;
    }

    const companies = portfolio.map(name => COMPANIES.find(c => c.name === name)).filter(Boolean);

    // Holdings table
    holdingsEl.innerHTML = companies.map(c => {
      const iscore = getInnovatorScore(c.name);
      const score = iscore ? iscore.composite.toFixed(0) : '—';
      const tier = iscore ? iscore.tier : '';
      const tierColor = tier === 'elite' ? '#22c55e' : tier === 'strong' ? '#60a5fa' : tier === 'promising' ? '#f59e0b' : '#6b7280';
      return `
        <div class="portfolio-holding-row">
          <div>
            <div class="ph-name" onclick="openCompanyModal('${c.name.replace(/'/g, "\\'")}')">${c.name}</div>
            <div class="ph-sector">${c.sector || ''}</div>
          </div>
          <div class="ph-valuation">${c.valuation || '—'}</div>
          <div class="ph-score" style="color:${tierColor}">${score} IS\u2122</div>
          <button class="ph-remove" data-name="${c.name.replace(/"/g, '&quot;')}">\u00d7</button>
        </div>
      `;
    }).join('');

    holdingsEl.querySelectorAll('.ph-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        portfolio = portfolio.filter(n => n !== btn.dataset.name);
        renderCompanyList(searchInput?.value || '');
        renderPortfolio();
      });
    });

    // Sector exposure
    const sectorCounts = {};
    companies.forEach(c => { sectorCounts[c.sector || 'Unknown'] = (sectorCounts[c.sector || 'Unknown'] || 0) + 1; });
    const sectorBars = Object.entries(sectorCounts).sort((a, b) => b[1] - a[1]);
    const maxSec = Math.max(...sectorBars.map(s => s[1]));
    const sectorColors = ['#FF6B2C', '#60a5fa', '#22c55e', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#ef4444'];

    document.getElementById('portfolio-sector-bars').innerHTML = sectorBars.map((s, i) => `
      <div class="portfolio-bar-item">
        <span class="portfolio-bar-label">${s[0]}</span>
        <div class="portfolio-bar-track">
          <div class="portfolio-bar-fill" style="width:${(s[1]/maxSec)*100}%; background:${sectorColors[i % sectorColors.length]}"></div>
        </div>
        <span class="portfolio-bar-pct">${((s[1]/companies.length)*100).toFixed(0)}%</span>
      </div>
    `).join('');

    // Stage distribution
    const stageCounts = {};
    companies.forEach(c => {
      const stage = c.stage || (c.valuation && c.valuation.includes('Public') ? 'Public' : 'Private');
      stageCounts[stage] = (stageCounts[stage] || 0) + 1;
    });
    const stageBars = Object.entries(stageCounts).sort((a, b) => b[1] - a[1]);
    const maxStage = Math.max(...stageBars.map(s => s[1]));

    document.getElementById('portfolio-stage-bars').innerHTML = stageBars.map((s, i) => `
      <div class="portfolio-bar-item">
        <span class="portfolio-bar-label">${s[0]}</span>
        <div class="portfolio-bar-track">
          <div class="portfolio-bar-fill" style="width:${(s[1]/maxStage)*100}%; background:${sectorColors[(i+3) % sectorColors.length]}"></div>
        </div>
        <span class="portfolio-bar-pct">${((s[1]/companies.length)*100).toFixed(0)}%</span>
      </div>
    `).join('');

    // Portfolio metrics
    const avgScore = companies.reduce((sum, c) => {
      const iscore = getInnovatorScore(c.name);
      return sum + (iscore ? iscore.composite : 0);
    }, 0) / companies.length;

    const uniqueSectors = new Set(companies.map(c => c.sector)).size;
    const diversificationScore = Math.min(100, Math.round((uniqueSectors / Math.max(companies.length, 1)) * 100 * 1.5));

    const govCompanies = typeof GOV_CONTRACTS !== 'undefined'
      ? companies.filter(c => getGovContractCompanySet().has(c.name)).length
      : 0;

    document.getElementById('portfolio-metrics').innerHTML = `
      <div class="portfolio-metric-card">
        <div class="portfolio-metric-value">${companies.length}</div>
        <div class="portfolio-metric-label">Companies</div>
      </div>
      <div class="portfolio-metric-card">
        <div class="portfolio-metric-value">${avgScore.toFixed(0)}</div>
        <div class="portfolio-metric-label">Avg IS\u2122</div>
      </div>
      <div class="portfolio-metric-card">
        <div class="portfolio-metric-value" style="color:${diversificationScore > 70 ? '#22c55e' : diversificationScore > 40 ? '#f59e0b' : '#ef4444'}">${diversificationScore}</div>
        <div class="portfolio-metric-label">Diversification</div>
      </div>
      <div class="portfolio-metric-card">
        <div class="portfolio-metric-value">${govCompanies}</div>
        <div class="portfolio-metric-label">Gov Contracts</div>
      </div>
    `;

    // Update URL hash
    const hash = new URLSearchParams();
    hash.set('portfolio', portfolio.join('|'));
    window.history.replaceState({}, '', '#' + hash.toString());
  }

  // Scenario simulator
  const scenarioBtn = document.getElementById('scenario-run');
  if (scenarioBtn) {
    scenarioBtn.addEventListener('click', () => {
      const scenario = document.getElementById('scenario-select')?.value || 'defense-up';
      const companies = portfolio.map(name => COMPANIES.find(c => c.name === name)).filter(Boolean);
      if (companies.length === 0) {
        document.getElementById('scenario-results').innerHTML = '<p style="color:var(--text-muted)">Add companies to your portfolio first.</p>';
        return;
      }

      const scenarioConfig = {
        // Geopolitical scenarios
        'defense-up': {
          label: 'Defense Budget +15%',
          description: 'Major geopolitical tensions drive increased defense spending',
          sectors: { 'Defense & Security': 3, 'Space & Aerospace': 2, 'Advanced Manufacturing': 1, 'Cybersecurity': 2, 'Autonomous Systems': 2 },
          default: 0
        },
        'defense-down': {
          label: 'Defense Budget −10%',
          description: 'Peace dividend scenario with reduced military spending',
          sectors: { 'Defense & Security': -2, 'Space & Aerospace': -1, 'Cybersecurity': -1 },
          default: 0
        },
        'china-tensions': {
          label: 'US-China Tech Decoupling',
          description: 'Accelerated reshoring and supply chain security focus',
          sectors: { 'Advanced Manufacturing': 3, 'Semiconductors': 3, 'Defense & Security': 2, 'Cybersecurity': 2, 'Robotics & Automation': 2 },
          default: 0
        },
        'nato-expansion': {
          label: 'NATO Modernization Push',
          description: 'Allied nations increase defense tech procurement',
          sectors: { 'Defense & Security': 3, 'Cybersecurity': 2, 'Space & Aerospace': 2, 'Autonomous Systems': 2 },
          default: 0
        },
        // Technology scenarios
        'ai-boom': {
          label: 'AI Investment Boom',
          description: 'Generative AI drives massive enterprise adoption',
          sectors: { 'Artificial Intelligence': 3, 'Robotics & Automation': 2, 'Cybersecurity': 1, 'Advanced Manufacturing': 1, 'BioTech & HealthTech': 1 },
          default: 0
        },
        'ai-regulation': {
          label: 'AI Regulation Wave',
          description: 'Strict AI safety regulations slow commercial deployment',
          sectors: { 'Artificial Intelligence': -2, 'Robotics & Automation': -1, 'Defense & Security': 1 },
          default: 0
        },
        'quantum-breakthrough': {
          label: 'Quantum Computing Breakthrough',
          description: 'Practical quantum advantage achieved earlier than expected',
          sectors: { 'Quantum Computing': 3, 'Cybersecurity': 2, 'BioTech & HealthTech': 2, 'FinTech & Infrastructure': 1 },
          default: 0
        },
        // Space scenarios
        'space-race': {
          label: 'Space Race Acceleration',
          description: 'Lunar and Mars programs drive commercial space boom',
          sectors: { 'Space & Aerospace': 3, 'Defense & Security': 1, 'Advanced Manufacturing': 1, 'Advanced Materials': 1 },
          default: 0
        },
        'starlink-dominance': {
          label: 'LEO Constellation Wars',
          description: 'Satellite internet competition intensifies',
          sectors: { 'Space & Aerospace': 2, 'Telecommunications': 2 },
          default: 0
        },
        // Energy scenarios
        'climate-push': {
          label: 'Climate Policy Push',
          description: 'Major climate legislation drives clean energy investment',
          sectors: { 'Nuclear Energy': 3, 'Climate & Energy': 3, 'Advanced Materials': 2, 'Next-Gen Mobility': 1 },
          default: 0
        },
        'nuclear-renaissance': {
          label: 'Nuclear Renaissance',
          description: 'SMRs gain regulatory approval and utility adoption',
          sectors: { 'Nuclear Energy': 3, 'Climate & Energy': 2, 'Advanced Manufacturing': 1 },
          default: 0
        },
        'fusion-breakthrough': {
          label: 'Fusion Ignition Achieved',
          description: 'Commercial fusion timeline accelerates dramatically',
          sectors: { 'Nuclear Energy': 3, 'Climate & Energy': 2, 'Advanced Materials': 1 },
          default: 0
        },
        'oil-shock': {
          label: 'Oil Price Spike ($150/bbl)',
          description: 'Energy crisis accelerates alternative energy adoption',
          sectors: { 'Nuclear Energy': 2, 'Climate & Energy': 2, 'Next-Gen Mobility': 2, 'Space & Aerospace': -1 },
          default: -1
        },
        // Economic scenarios
        'recession': {
          label: 'Recession Scenario',
          description: 'Economic downturn reduces VC funding and enterprise spend',
          sectors: { 'Defense & Security': 1, 'Cybersecurity': 0, 'BioTech & HealthTech': 0 },
          default: -2
        },
        'rate-cuts': {
          label: 'Fed Rate Cuts (200bp)',
          description: 'Lower rates boost growth equity valuations',
          sectors: { 'Space & Aerospace': 2, 'Artificial Intelligence': 2, 'BioTech & HealthTech': 1 },
          default: 1
        },
        'ipo-window': {
          label: 'IPO Window Opens',
          description: 'Public markets receptive to tech IPOs',
          sectors: { 'Space & Aerospace': 2, 'Artificial Intelligence': 2, 'Defense & Security': 2, 'BioTech & HealthTech': 1 },
          default: 1
        },
        // Regulatory scenarios
        'chips-act-boost': {
          label: 'CHIPS Act Phase 2',
          description: 'Additional $50B+ in semiconductor manufacturing incentives',
          sectors: { 'Semiconductors': 3, 'Advanced Manufacturing': 2, 'Robotics & Automation': 1 },
          default: 0
        },
        'fda-fast-track': {
          label: 'FDA Accelerated Approvals',
          description: 'Biotech regulatory streamlining increases',
          sectors: { 'BioTech & HealthTech': 3, 'Artificial Intelligence': 1 },
          default: 0
        },
        'ukraine-rebuild': {
          label: 'Ukraine Reconstruction ($500B)',
          description: 'Massive reconstruction effort creates demand for defense, infrastructure, and energy tech',
          sectors: { 'Defense & Security': 2, 'Advanced Manufacturing': 3, 'Climate & Energy': 2, 'Autonomous Systems': 2, 'Cybersecurity': 1 },
          default: 0
        },
        'indo-pacific': {
          label: 'Indo-Pacific Security Push',
          description: 'Increased military presence and allied defense modernization in the Pacific',
          sectors: { 'Defense & Security': 3, 'Space & Aerospace': 2, 'Autonomous Systems': 3, 'Cybersecurity': 2 },
          default: 0
        },
        'robotics-boom': {
          label: 'Robotics Manufacturing Boom',
          description: 'Labor shortages drive rapid adoption of industrial and service robotics',
          sectors: { 'Robotics & Automation': 3, 'Artificial Intelligence': 2, 'Advanced Manufacturing': 2, 'Autonomous Systems': 2 },
          default: 0
        },
        'autonomous-vehicles': {
          label: 'Autonomous Vehicles Approved',
          description: 'Major regulatory approvals for L4/L5 autonomous driving',
          sectors: { 'Autonomous Systems': 3, 'Artificial Intelligence': 2, 'Robotics & Automation': 2, 'Next-Gen Mobility': 3 },
          default: 0
        },
        'ai-chip-shortage': {
          label: 'AI Chip Shortage Intensifies',
          description: 'GPU/AI accelerator demand far exceeds supply, bottlenecking AI deployment',
          sectors: { 'Semiconductors': 3, 'Artificial Intelligence': -1, 'Advanced Manufacturing': 2 },
          default: 0
        },
        'moon-economy': {
          label: 'Artemis Moon Economy',
          description: 'Lunar Gateway and Artemis program create sustained cis-lunar economy',
          sectors: { 'Space & Aerospace': 3, 'Advanced Manufacturing': 1, 'Robotics & Automation': 1, 'Advanced Materials': 2 },
          default: 0
        },
        'space-tourism': {
          label: 'Space Tourism Takes Off',
          description: 'Commercial suborbital and orbital tourism becomes mainstream',
          sectors: { 'Space & Aerospace': 2, 'Next-Gen Mobility': 1 },
          default: 0
        },
        'asteroid-mining': {
          label: 'Asteroid Mining Breakthrough',
          description: 'First successful resource extraction from near-Earth asteroids',
          sectors: { 'Space & Aerospace': 3, 'Advanced Materials': 2, 'Robotics & Automation': 1 },
          default: 0
        },
        'grid-crisis': {
          label: 'Grid Infrastructure Crisis',
          description: 'Power grid failures and data center demand create urgent infrastructure needs',
          sectors: { 'Nuclear Energy': 3, 'Climate & Energy': 3, 'Advanced Manufacturing': 1, 'Semiconductors': 1 },
          default: 0
        },
        'ev-mandate': {
          label: 'EV Mandate Acceleration',
          description: 'Aggressive EV mandates accelerate electrification timelines',
          sectors: { 'Next-Gen Mobility': 3, 'Climate & Energy': 2, 'Advanced Materials': 2, 'Advanced Manufacturing': 1 },
          default: 0
        },
        'hydrogen-economy': {
          label: 'Hydrogen Economy Emerges',
          description: 'Green hydrogen reaches cost parity for industrial applications',
          sectors: { 'Climate & Energy': 3, 'Advanced Manufacturing': 1, 'Advanced Materials': 2, 'Nuclear Energy': 1 },
          default: 0
        },
        'inflation-spike': {
          label: 'Inflation Spike (8%+)',
          description: 'Persistent inflation pressures margins and raises cost of capital',
          sectors: { 'Defense & Security': 1, 'Nuclear Energy': 0 },
          default: -2
        },
        'venture-winter': {
          label: 'Venture Funding Winter',
          description: 'VC deployment drops 50%+ — only best-capitalized survive',
          sectors: { 'Defense & Security': 0, 'Nuclear Energy': -1 },
          default: -3
        },
        'ma-wave': {
          label: 'M&A Wave (Big Tech Acquirers)',
          description: 'Large incumbents acquire frontier tech startups at premium valuations',
          sectors: { 'Artificial Intelligence': 3, 'Cybersecurity': 2, 'Robotics & Automation': 2, 'Space & Aerospace': 1, 'Defense & Security': 1 },
          default: 1
        },
        'export-controls': {
          label: 'Export Controls Tightened',
          description: 'Expanded ITAR/EAR controls restrict international sales',
          sectors: { 'Defense & Security': 1, 'Semiconductors': -2, 'Space & Aerospace': -1, 'Artificial Intelligence': -1 },
          default: 0
        },
        'antitrust-wave': {
          label: 'Antitrust Enforcement Wave',
          description: 'Aggressive antitrust action creates openings for smaller players',
          sectors: { 'Artificial Intelligence': 1, 'Cybersecurity': 1, 'FinTech & Infrastructure': 1 },
          default: 1
        },
        'carbon-tax': {
          label: 'Carbon Tax Implementation',
          description: 'Federal carbon pricing makes clean energy economically dominant',
          sectors: { 'Nuclear Energy': 3, 'Climate & Energy': 3, 'Next-Gen Mobility': 2, 'Advanced Materials': 1 },
          default: 0
        },
        'biotech-breakthrough': {
          label: 'Major Biotech Breakthrough',
          description: 'Breakthrough in gene therapy, drug delivery, or synthetic biology',
          sectors: { 'BioTech & HealthTech': 3, 'Advanced Materials': 1, 'Artificial Intelligence': 1 },
          default: 0
        },
        'pandemic-prep': {
          label: 'Pandemic Preparedness Push',
          description: 'New pandemic response infrastructure and biodefense investment',
          sectors: { 'BioTech & HealthTech': 3, 'Defense & Security': 1, 'Artificial Intelligence': 1, 'Robotics & Automation': 1 },
          default: 0
        },
        'longevity-boom': {
          label: 'Longevity Research Boom',
          description: 'Anti-aging and longevity science attracts massive investment',
          sectors: { 'BioTech & HealthTech': 3, 'Artificial Intelligence': 1 },
          default: 0
        }
      };

      const config = scenarioConfig[scenario] || scenarioConfig['defense-up'];

      const results = companies.map(c => {
        const sectorImpact = config.sectors[c.sector] !== undefined ? config.sectors[c.sector] : (config.default || 0);
        // Gov traction multiplier — companies with gov contracts get amplified impact in defense/gov scenarios
        const hasGovContracts = getGovContractCompanySet().has(c.name);
        const govMultiplier = hasGovContracts && sectorImpact > 0 ? 1.5 : hasGovContracts && sectorImpact < 0 ? 0.7 : 1;
        // Company-specific factors
        const score = c.score || 50;
        const scoreFactor = score > 80 ? 1.2 : score > 60 ? 1.0 : 0.8;
        const rawImpact = sectorImpact * govMultiplier * scoreFactor;
        const totalImpact = Math.round(rawImpact * 10) / 10;

        // Probability-weighted return estimate
        const baseReturnRange = sectorImpact > 0 ? [5, 15 + sectorImpact * 8] : sectorImpact < 0 ? [-15 + sectorImpact * 5, 0] : [-3, 5];
        const adjustedLow = Math.round(baseReturnRange[0] * scoreFactor * govMultiplier);
        const adjustedHigh = Math.round(baseReturnRange[1] * scoreFactor * govMultiplier);

        const impactClass = totalImpact > 0 ? 'positive' : totalImpact < 0 ? 'negative' : 'neutral';
        const impactLabel = totalImpact > 0 ? `+${totalImpact.toFixed(1)} Tailwind` : totalImpact < 0 ? `${totalImpact.toFixed(1)} Headwind` : 'Neutral';

        // Strategic factors
        const factors = [];
        if (hasGovContracts && sectorImpact > 0) factors.push('Gov Contract Leverage');
        if (score >= 80) factors.push('High Frontier Score');
        if (c.sector === 'Defense & Security' && scenario.includes('defense')) factors.push('Direct Defense Exposure');
        if (c.stage === 'Production' || c.stage === 'Growth') factors.push('Scale Advantage');
        if (c.stage === 'Seed' || c.stage === 'Series A') factors.push('High Beta');

        return { name: c.name, impact: totalImpact, impactClass, impactLabel, sector: c.sector, returnRange: `${adjustedLow > 0 ? '+' : ''}${adjustedLow}% to ${adjustedHigh > 0 ? '+' : ''}${adjustedHigh}%`, factors, score, hasGovContracts };
      }).sort((a, b) => b.impact - a.impact);

      // Calculate portfolio-wide impact
      const avgImpact = results.reduce((sum, r) => sum + r.impact, 0) / results.length;
      const positiveCount = results.filter(r => r.impact > 0).length;
      const negativeCount = results.filter(r => r.impact < 0).length;
      const neutralCount = results.filter(r => r.impact === 0).length;
      const govExposedCount = results.filter(r => r.hasGovContracts).length;

      const portfolioSentiment = avgImpact > 1.5 ? 'Strong Tailwind' : avgImpact > 0.3 ? 'Mild Tailwind' : avgImpact < -1.5 ? 'Strong Headwind' : avgImpact < -0.3 ? 'Mild Headwind' : 'Neutral';
      const sentimentColor = avgImpact > 0 ? '#22c55e' : avgImpact < 0 ? '#ef4444' : '#f59e0b';
      const sentimentEmoji = avgImpact > 1.5 ? '🟢' : avgImpact > 0.3 ? '🟡' : avgImpact < -1.5 ? '🔴' : avgImpact < -0.3 ? '🟠' : '⚪';

      // Calculate sector concentration risk
      const sectorCounts = {};
      results.forEach(r => { sectorCounts[r.sector] = (sectorCounts[r.sector] || 0) + 1; });
      const topSector = Object.entries(sectorCounts).sort((a, b) => b[1] - a[1])[0];
      const concentrationRisk = topSector && (topSector[1] / results.length) > 0.5 ? 'High' : topSector && (topSector[1] / results.length) > 0.3 ? 'Medium' : 'Low';
      const concentrationColor = concentrationRisk === 'High' ? '#ef4444' : concentrationRisk === 'Medium' ? '#f59e0b' : '#22c55e';

      document.getElementById('scenario-results').innerHTML = `
        <div style="margin-bottom:16px;padding:16px;background:rgba(255,255,255,0.05);border-radius:12px;border:1px solid rgba(255,255,255,0.08);">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
            <span style="font-size:20px;">${sentimentEmoji}</span>
            <p style="margin:0;font-size:15px;font-weight:700;color:var(--text-primary)">${config.label}</p>
          </div>
          <p style="margin:0 0 12px;font-size:12px;color:var(--text-muted)">${config.description || ''}</p>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:12px;text-align:center;">
            <div>
              <div style="font-size:18px;font-weight:700;color:${sentimentColor}">${portfolioSentiment}</div>
              <div style="font-size:10px;color:var(--text-muted)">Net Impact</div>
            </div>
            <div>
              <div style="font-size:18px;font-weight:600;color:#22c55e">${positiveCount}</div>
              <div style="font-size:10px;color:var(--text-muted)">Tailwinds</div>
            </div>
            <div>
              <div style="font-size:18px;font-weight:600;color:#ef4444">${negativeCount}</div>
              <div style="font-size:10px;color:var(--text-muted)">Headwinds</div>
            </div>
            <div>
              <div style="font-size:18px;font-weight:600;color:#60a5fa">${govExposedCount}</div>
              <div style="font-size:10px;color:var(--text-muted)">Gov Exposed</div>
            </div>
            <div>
              <div style="font-size:18px;font-weight:600;color:${concentrationColor}">${concentrationRisk}</div>
              <div style="font-size:10px;color:var(--text-muted)">Sector Risk</div>
            </div>
          </div>
        </div>
        ${results.map(r => `
          <div class="scenario-result-item" style="padding:10px 12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <span class="scenario-company" style="flex:1;min-width:140px;">${r.name} <span style="font-size:11px;color:var(--text-muted)">${r.sector}</span></span>
            <span style="font-size:11px;color:var(--text-muted);font-family:'Space Grotesk',monospace;">${r.returnRange}</span>
            <span class="scenario-impact ${r.impactClass}" style="min-width:100px;text-align:right;">${r.impactLabel}</span>
            ${r.factors.length > 0 ? `<div style="width:100%;display:flex;gap:4px;flex-wrap:wrap;margin-top:2px;">${r.factors.map(f => `<span style="font-size:9px;padding:1px 6px;border-radius:3px;background:rgba(255,255,255,0.06);color:var(--text-muted);">${f}</span>`).join('')}</div>` : ''}
          </div>
        `).join('')}
      `;
    });
  }

  // Share & clear buttons
  document.getElementById('portfolio-share')?.addEventListener('click', () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).then(() => {
      const btn = document.getElementById('portfolio-share');
      btn.textContent = '\u2713 Copied!';
      setTimeout(() => { btn.textContent = '\ud83d\udccb Copy Shareable URL'; }, 1500);
    });
  });

  document.getElementById('portfolio-clear')?.addEventListener('click', () => {
    portfolio = [];
    window.history.replaceState({}, '', window.location.pathname + window.location.search);
    renderCompanyList(searchInput?.value || '');
    renderPortfolio();
  });

  // Search filter
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      renderCompanyList(searchInput.value);
    });
  }

  renderCompanyList();
  renderPortfolio();
}

// ═══════════════════════════════════════════════════════
// IL30 HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════

function getCompanyConviction(companyName) {
  if (typeof FIELD_NOTES !== 'undefined') {
    var note = FIELD_NOTES.find(function(n) { return n.company === companyName; });
    if (note && note.conviction) return note.conviction;
  }
  return null;
}

function getConvictionBadgeHTML(conviction) {
  if (!conviction) return '';
  var badges = {
    'strong-buy': { label: 'STRONG BUY', cls: 'conviction-strong-buy', icon: '🟢' },
    'buy': { label: 'BUY', cls: 'conviction-buy', icon: '🔵' },
    'watch': { label: 'WATCH', cls: 'conviction-watch', icon: '🟡' },
    'caution': { label: 'CAUTION', cls: 'conviction-caution', icon: '🔴' }
  };
  var b = badges[conviction];
  if (!b) return '';
  return '<span class="conviction-badge ' + b.cls + '">' + b.icon + ' ' + b.label + '</span>';
}

// ═══════════════════════════════════════════════════════
// IL30 PREMIUM SHOWCASE
// ═══════════════════════════════════════════════════════

function renderIL30Showcase() {
  var container = document.getElementById('il30-showcase-grid');
  if (!container) return;
  if (typeof INNOVATORS_LEAGUE_30 === 'undefined' || typeof COMPANIES === 'undefined') return;

  var il30Names = INNOVATORS_LEAGUE_30.slice().sort(function(a, b) {
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  });
  var html = '';

  il30Names.forEach(function(name, idx) {
    var company = COMPANIES.find(function(c) { return c.name === name; });
    if (!company) return;

    var sectorInfo = (typeof SECTORS !== 'undefined' && SECTORS[company.sector]) ? SECTORS[company.sector] : { icon: '📦', color: '#6b7280' };

    // Description — first sentence, always present
    var desc = '—';
    if (company.description) {
      var firstSentence = company.description.match(/^[^.!?]+[.!?]/);
      desc = firstSentence ? firstSentence[0] : company.description.substring(0, 120);
    }

    // Conviction badge
    var conviction = getCompanyConviction(name);
    var convictionBadge = getConvictionBadgeHTML(conviction);

    // ROS Connected indicator
    var rosConnected = '';
    if (typeof FOUNDER_CONNECTIONS !== 'undefined' && FOUNDER_CONNECTIONS[name] && FOUNDER_CONNECTIONS[name].metFounder === true) {
      rosConnected = '<span class="ros-connected-mini">🤝 ROS</span>';
    }

    // Stephen's insight — always show, fallback if missing
    var insight = company.insight || 'Featured in the Innovators League 30 — the top ' + company.sector + ' company to watch.';
    var truncatedInsight = insight.length > 130 ? insight.substring(0, 130).trim() + '…' : insight;

    // Key stats row — always show founder, stage, and funding (with fallbacks)
    var founder = company.founder ? (company.founder.length > 28 ? company.founder.substring(0, 26) + '…' : company.founder) : '—';
    var stage = company.fundingStage || '—';
    var raised = company.totalRaised || company.valuation || '—';
    var location = company.location || '—';

    // Sector badge
    var sectorBadge = '<span class="il30-sector-badge" style="background:' + sectorInfo.color + '15;color:' + sectorInfo.color + ';border:1px solid ' + sectorInfo.color + '30">' + sectorInfo.icon + ' ' + escapeHtml(company.sector) + '</span>';

    // Rank number
    var rankNum = '<div class="il30-rank">#' + (idx + 1) + '</div>';

    // Build card with CONSISTENT layout — every card has the same slots
    html += '<a class="il30-card" href="company.html?c=' + encodeURIComponent(name) + '">';
    html += '<div class="il30-card-header">';
    html += rankNum;
    html += '<div class="il30-card-badges">' + sectorBadge + convictionBadge + rosConnected + '</div>';
    html += '</div>';
    html += '<div class="il30-card-name">' + escapeHtml(name) + '</div>';
    html += '<div class="il30-card-founder">Founded by <strong>' + escapeHtml(founder) + '</strong></div>';
    html += '<div class="il30-card-desc">' + escapeHtml(desc) + '</div>';
    html += '<div class="il30-card-insight"><span class="il30-insight-label">ROS TAKE</span>' + escapeHtml(truncatedInsight) + '</div>';
    html += '<div class="il30-card-stats">';
    html += '<div class="il30-stat"><span class="il30-stat-label">Stage</span><span class="il30-stat-value">' + escapeHtml(stage) + '</span></div>';
    html += '<div class="il30-stat"><span class="il30-stat-label">Raised</span><span class="il30-stat-value">' + escapeHtml(raised) + '</span></div>';
    html += '<div class="il30-stat"><span class="il30-stat-label">Location</span><span class="il30-stat-value">' + escapeHtml(location) + '</span></div>';
    html += '</div>';
    html += '</a>';
  });

  container.innerHTML = html;
}

// ═══════════════════════════════════════════════════════
// ROS INNOVATOR 50 — ANNUAL RANKING
// ═══════════════════════════════════════════════════════
function initInnovator50() {
  if (typeof INNOVATOR_50 === 'undefined' || typeof INNOVATOR_50_META === 'undefined') return;

  const previewGrid = document.getElementById('innovator50-preview');
  const fullGrid = document.getElementById('innovator50-grid');
  if (!previewGrid && !fullGrid) return;

  // Build the IL30 list: use INNOVATORS_LEAGUE_30 if available to filter INNOVATOR_50,
  // and auto-generate entries for any IL30 companies not in INNOVATOR_50
  const il30Names = typeof INNOVATORS_LEAGUE_30 !== 'undefined' ? INNOVATORS_LEAGUE_30 : [];

  // Populate category filter from IL30 companies
  const categoryFilter = document.getElementById('i50-category');
  if (categoryFilter && il30Names.length > 0) {
    const il30Companies = il30Names.map(name => {
      const existing = INNOVATOR_50.find(c => c.company === name);
      if (existing) return existing;
      const company = COMPANIES.find(c => c.name === name);
      if (!company) return null;
      return {
        company: name,
        category: company.sector || 'Other',
        highlights: [company.description ? company.description.substring(0, 120) : ''],
        thesis: company.description || '',
        rank: 0
      };
    }).filter(Boolean);
    const categories = [...new Set(il30Companies.map(c => c.category))].sort();
    categories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      categoryFilter.appendChild(opt);
    });
  } else if (categoryFilter) {
    const categories = [...new Set(INNOVATOR_50.map(c => c.category))].sort();
    categories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      categoryFilter.appendChild(opt);
    });
  }

  function renderI50Card(item) {
    const company = COMPANIES.find(c => c.name === item.company);
    const sectorInfo = SECTORS[item.category] || { icon: '📦', color: '#6b7280' };
    const rankClass = item.rank === 1 ? 'gold' : item.rank === 2 ? 'silver' : item.rank === 3 ? 'bronze' : '';
    const rankDisplay = item.rank <= 3 ? ['🥇', '🥈', '🥉'][item.rank - 1] : `#${item.rank}`;
    const valuation = company?.valuation || '';

    // Movement indicator
    let movement = '';
    if (item.yoyChange === 'new') movement = '<span class="i50-movement new">NEW</span>';
    else if (item.yoyChange === 'up') movement = '<span class="i50-movement up">↑</span>';
    else if (item.yoyChange === 'down') movement = '<span class="i50-movement down">↓</span>';

    const badges = (item.badges || []).map(b => `<span class="i50-badge">${b}</span>`).join('');

    // Score display (if available)
    let scoreDisplay = '';
    if (item.totalScore) {
      const scoreColor = item.totalScore >= 45 ? '#22c55e' : item.totalScore >= 40 ? '#60a5fa' : item.totalScore >= 35 ? '#f59e0b' : '#6b7280';
      scoreDisplay = `<span class="i50-score" style="color: ${scoreColor}" title="ROS Score: ${item.totalScore}/50">${item.totalScore}/50</span>`;
    }

    // Conviction indicator (if available)
    let convictionDisplay = '';
    if (item.convictionLevel) {
      const level = item.convictionLevel >= 9 ? 'high' : item.convictionLevel >= 7 ? 'medium' : 'standard';
      convictionDisplay = `<span class="i50-conviction ${level}" title="ROS Conviction: ${item.convictionLevel}/10">⚡</span>`;
    }

    // ROS Connection indicator
    let rosConnection = '';
    if (item.rosConnection) {
      rosConnection = '<span class="i50-ros-connection" title="ROS has direct connection">🤝</span>';
    }

    return `
      <div class="i50-card ${rankClass}" onclick="showInnovator50Detail('${item.company.replace(/'/g, "\\'")}')">
        <div class="i50-rank-section">
          <div class="i50-rank ${rankClass}">${rankDisplay}</div>
          ${movement}
        </div>
        <div class="i50-content">
          <div class="i50-header">
            <div class="i50-company-name">${item.company} ${rosConnection}</div>
            <div class="i50-category" style="color: ${sectorInfo.color}">${sectorInfo.icon} ${item.category}</div>
          </div>
          <div class="i50-badges">${badges}</div>
          <ul class="i50-highlights">
            ${item.highlights.slice(0, 2).map(h => `<li>${h}</li>`).join('')}
          </ul>
          <div class="i50-footer">
            ${scoreDisplay}
            ${convictionDisplay}
            ${valuation ? `<span class="i50-valuation">${valuation}</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  // Show detailed Innovator 50 modal with bull/bear case, founder's note, etc.
  window.showInnovator50Detail = function(companyName) {
    const item = INNOVATOR_50.find(c => c.company === companyName);
    if (!item) {
      openCompanyModal(companyName);
      return;
    }

    const company = COMPANIES.find(c => c.name === companyName);
    const sectorInfo = SECTORS[item.category] || { icon: '📦', color: '#6b7280' };
    const rankDisplay = item.rank <= 3 ? ['🥇', '🥈', '🥉'][item.rank - 1] : `#${item.rank}`;

    const modal = document.getElementById('modal-body');
    if (!modal) {
      openCompanyModal(companyName);
      return;
    }

    // Build score breakdown if available
    let scoreBreakdown = '';
    if (item.scores) {
      scoreBreakdown = `
        <div class="i50-detail-scores">
          <h4>ROS Score Breakdown</h4>
          <div class="score-grid">
            <div class="score-item"><span class="score-label">Tech Moat</span><span class="score-value">${item.scores.techMoat}/10</span></div>
            <div class="score-item"><span class="score-label">Momentum</span><span class="score-value">${item.scores.momentum}/10</span></div>
            <div class="score-item"><span class="score-label">Team</span><span class="score-value">${item.scores.team}/10</span></div>
            <div class="score-item"><span class="score-label">Capital Efficiency</span><span class="score-value">${item.scores.capitalEfficiency}/10</span></div>
            <div class="score-item"><span class="score-label">Gov Traction</span><span class="score-value">${item.scores.govTraction}/10</span></div>
            <div class="score-total"><span class="score-label">Total</span><span class="score-value">${item.totalScore}/50</span></div>
          </div>
        </div>
      `;
    }

    // Build bull/bear/bet section if available
    let investmentThesis = '';
    if (item.bullCase || item.bearCase || item.theBet) {
      investmentThesis = `
        <div class="i50-detail-thesis">
          <h4>Investment Thesis</h4>
          ${item.bullCase ? `<div class="thesis-section bull"><span class="thesis-label">🟢 Bull Case</span><p>${item.bullCase}</p></div>` : ''}
          ${item.bearCase ? `<div class="thesis-section bear"><span class="thesis-label">🔴 Bear Case</span><p>${item.bearCase}</p></div>` : ''}
          ${item.theBet ? `<div class="thesis-section bet"><span class="thesis-label">🎯 The Bet</span><p>${item.theBet}</p></div>` : ''}
        </div>
      `;
    }

    // Founder's note if available
    let foundersNote = '';
    if (item.foundersNote) {
      foundersNote = `
        <div class="i50-detail-note">
          <h4>📝 Founder's Note</h4>
          <blockquote>"${item.foundersNote}"</blockquote>
          <span class="note-attribution">— ROS Research Team</span>
        </div>
      `;
    }

    // Milestones section
    let milestones = '';
    if (item.whyNow || item.nextMilestone || item.keyRisk) {
      milestones = `
        <div class="i50-detail-milestones">
          ${item.whyNow ? `<div class="milestone-item"><span class="milestone-label">Why Now</span><p>${item.whyNow}</p></div>` : ''}
          ${item.nextMilestone ? `<div class="milestone-item"><span class="milestone-label">Next Milestone</span><p>${item.nextMilestone}</p></div>` : ''}
          ${item.keyRisk ? `<div class="milestone-item"><span class="milestone-label">Key Risk</span><p>${item.keyRisk}</p></div>` : ''}
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="i50-detail-modal">
        <div class="i50-detail-header">
          <div class="i50-detail-rank ${item.rank <= 3 ? ['gold', 'silver', 'bronze'][item.rank - 1] : ''}">${rankDisplay}</div>
          <div class="i50-detail-title">
            <h2>${item.company}</h2>
            <span class="i50-detail-category" style="color: ${sectorInfo.color}">${sectorInfo.icon} ${item.category}</span>
          </div>
          ${item.convictionLevel ? `<div class="i50-detail-conviction">Conviction: ${item.convictionLevel}/10</div>` : ''}
        </div>

        <div class="i50-detail-badges">
          ${(item.badges || []).map(b => `<span class="i50-badge">${b}</span>`).join('')}
        </div>

        <div class="i50-detail-highlights">
          <h4>Key Highlights</h4>
          <ul>
            ${item.highlights.map(h => `<li>${h}</li>`).join('')}
          </ul>
        </div>

        ${scoreBreakdown}
        ${investmentThesis}
        ${foundersNote}
        ${milestones}

        ${item.rosConnection ? `<div class="i50-ros-badge">🤝 ROS Direct Connection: ${item.rosConnection}</div>` : ''}

        <div class="i50-detail-actions">
          <button onclick="openCompanyModal('${companyName.replace(/'/g, "\\'")}')">View Full Company Profile</button>
        </div>
      </div>
    `;

    document.getElementById('company-modal').classList.add('active');
    document.getElementById('modal-overlay').classList.add('active');
  };

  function renderInnovator50() {
    const selectedCategory = document.getElementById('i50-category')?.value || 'all';

    // Use IL30 list if available
    let items;
    if (il30Names.length > 0) {
      items = il30Names.map((name, idx) => {
        const existing = INNOVATOR_50.find(c => c.company === name);
        if (existing) return { ...existing, rank: idx + 1 };
        const company = COMPANIES.find(c => c.name === name);
        if (!company) return null;
        return {
          company: name,
          category: company.sector || 'Other',
          highlights: [company.description ? company.description.substring(0, 120) : ''],
          thesis: company.description || '',
          rank: idx + 1,
          badges: company.tags ? company.tags.slice(0, 3) : []
        };
      }).filter(Boolean);
    } else {
      items = [...INNOVATOR_50];
    }

    if (selectedCategory !== 'all') {
      items = items.filter(i => i.category === selectedCategory);
    }

    // Render all items in preview grid (no split for IL30)
    if (previewGrid) {
      previewGrid.innerHTML = items.map(item => renderI50Card(item)).join('');
    }

    // Clear full grid since we're showing everything in preview
    if (fullGrid) {
      fullGrid.innerHTML = '';
    }

    // Add animation delays
    document.querySelectorAll('.i50-card').forEach((card, i) => {
      card.style.animationDelay = `${i * 0.03}s`;
    });
  }

  // Category filter
  if (categoryFilter) {
    categoryFilter.addEventListener('change', renderInnovator50);
  }

  // Methodology button
  const methodBtn = document.getElementById('i50-methodology-btn');
  if (methodBtn) {
    methodBtn.addEventListener('click', () => showInnovator50Methodology());
  }

  // Share button
  const shareBtn = document.getElementById('i50-share-btn');
  if (shareBtn) {
    shareBtn.addEventListener('click', () => shareInnovator50());
  }

  // Nominate button
  const nominateBtn = document.getElementById('i50-nominate-btn');
  if (nominateBtn && INNOVATOR_50_META.nominateLink) {
    nominateBtn.href = INNOVATOR_50_META.nominateLink;
  }

  // Year selector functionality
  const yearBtns = document.querySelectorAll('.i50-year-btn');
  yearBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      yearBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const year = parseInt(btn.dataset.year);
      renderHistoricalRanking(year);
    });
  });

  // Render historical ranking for a specific year
  function renderHistoricalRanking(year) {
    // Update the header badge and subtitle based on year
    const badge = document.querySelector('.innovator50-badge');
    const subtitle = document.getElementById('i50-subtitle');

    if (year === 2026) {
      // Current year - use regular rendering
      if (badge) badge.textContent = '🏆 2026 ANNUAL RANKING';
      if (subtitle) subtitle.textContent = "The Under-the-Radar Edition — 50 frontier tech companies you should be watching that you probably haven't heard of yet. No SpaceX. No OpenAI. No Anthropic.";
      renderInnovator50();
      return;
    }

    // Historical year - use INNOVATOR_50_HISTORY
    if (typeof INNOVATOR_50_HISTORY === 'undefined' || !INNOVATOR_50_HISTORY[year]) {
      if (previewGrid) previewGrid.innerHTML = '';
      if (fullGrid) fullGrid.innerHTML = '<div class="i50-no-data">Historical data not available for ' + year + '</div>';
      return;
    }

    const histData = INNOVATOR_50_HISTORY[year];

    // Update header for historical year
    if (badge) badge.textContent = `📜 ${year} ARCHIVE`;
    if (subtitle) subtitle.textContent = histData.subtitle || histData.methodology?.substring(0, 150) + '...';

    const selectedCategory = document.getElementById('i50-category')?.value || 'all';

    // Use full rankings if available, otherwise convert simple rankings
    let items;
    if (histData.fullRankings) {
      items = [...histData.fullRankings];
    } else {
      // Fallback to simple rankings object
      items = Object.entries(histData.rankings)
        .filter(([company, rank]) => rank !== null)
        .map(([company, rank]) => {
          const companyData = COMPANIES.find(c => c.name === company);
          return {
            rank,
            company,
            category: companyData?.sector || 'Unknown',
            highlights: [companyData?.description?.substring(0, 80) || ''],
            thesis: companyData?.description || '',
            yoyChange: 'same',
            badges: []
          };
        })
        .sort((a, b) => a.rank - b.rank);
    }

    if (selectedCategory !== 'all') {
      items = items.filter(i => i.category === selectedCategory);
    }

    // Render preview (top 10)
    if (previewGrid) {
      const previewItems = items.slice(0, 10);
      previewGrid.innerHTML = previewItems.map(item => renderHistoricalCard(item, year)).join('');
    }

    // Render full grid (11-50)
    if (fullGrid) {
      const remainingItems = items.slice(10, 50);
      fullGrid.innerHTML = remainingItems.map(item => renderHistoricalCard(item, year)).join('');
    }

    // Add animation delays
    document.querySelectorAll('.i50-card').forEach((card, i) => {
      card.style.animationDelay = `${i * 0.03}s`;
    });
  }

  // Render a historical card with full data
  function renderHistoricalCard(item, year) {
    const sectorInfo = SECTORS[item.category] || { icon: '📦', color: '#6b7280' };
    const rankClass = item.rank === 1 ? 'gold' : item.rank === 2 ? 'silver' : item.rank === 3 ? 'bronze' : '';
    const rankDisplay = item.rank <= 3 ? ['🥇', '🥈', '🥉'][item.rank - 1] : `#${item.rank}`;

    // Check if company is still in 2026 list
    const currentEntry = INNOVATOR_50.find(c => c.company === item.company);
    let statusBadge = '';
    if (currentEntry) {
      const change = item.rank - currentEntry.rank;
      if (change > 0) statusBadge = `<span class="i50-status-badge up">Now #${currentEntry.rank} in 2026</span>`;
      else if (change < 0) statusBadge = `<span class="i50-status-badge down">Now #${currentEntry.rank} in 2026</span>`;
      else statusBadge = `<span class="i50-status-badge same">Still #${currentEntry.rank} in 2026</span>`;
    } else {
      statusBadge = `<span class="i50-status-badge dropped">Not in 2026 list</span>`;
    }

    // Movement indicator from yoyChange
    let movement = '';
    if (item.yoyChange === 'new') movement = '<span class="i50-movement new">NEW</span>';
    else if (item.yoyChange === 'up') movement = '<span class="i50-movement up">↑</span>';
    else if (item.yoyChange === 'down') movement = '<span class="i50-movement down">↓</span>';

    const badges = (item.badges || []).map(b => `<span class="i50-badge">${b}</span>`).join('');

    return `
      <div class="i50-card historical ${rankClass}" onclick="openCompanyModal('${item.company.replace(/'/g, "\\'")}')">
        <div class="i50-rank-section">
          <div class="i50-rank ${rankClass}">${rankDisplay}</div>
          ${movement}
        </div>
        <div class="i50-content">
          <div class="i50-header">
            <div class="i50-company-name">${item.company}</div>
            <div class="i50-category" style="color: ${sectorInfo.color}">${sectorInfo.icon} ${item.category}</div>
          </div>
          <div class="i50-badges">${badges}</div>
          <ul class="i50-highlights">
            ${(item.highlights || []).slice(0, 2).map(h => `<li>${h}</li>`).join('')}
          </ul>
          <div class="i50-footer">
            ${statusBadge}
          </div>
        </div>
      </div>
    `;
  }

  renderInnovator50();
}

function showInnovator50Methodology() {
  const meta = INNOVATOR_50_META;
  const body = document.getElementById('modal-body');
  body.innerHTML = `
    <div class="i50-methodology-modal">
      <span class="modal-sector-badge" style="background: linear-gradient(135deg, #ffd700, #ff6b2c); color: #000;">METHODOLOGY</span>
      <h2 class="modal-company-name" style="margin-top: 12px;">${meta.title} — ${meta.year}</h2>
      <p style="color: var(--text-muted); font-size: 14px; margin-bottom: 20px;">Released ${new Date(meta.releaseDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>

      <div style="background: var(--bg-tertiary); border-radius: 8px; padding: 20px; margin-bottom: 20px;">
        <h3 style="font-size: 14px; font-weight: 600; color: var(--text-primary); margin-bottom: 12px;">About the Ranking</h3>
        <p style="font-size: 14px; line-height: 1.7; color: var(--text-secondary);">${meta.methodology}</p>
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="font-size: 14px; font-weight: 600; color: var(--text-primary); margin-bottom: 12px;">Selection Criteria</h3>
        <ul style="list-style: none; padding: 0; margin: 0;">
          ${meta.selectionCriteria.map(c => `
            <li style="display: flex; align-items: flex-start; gap: 10px; margin-bottom: 10px;">
              <span style="color: var(--accent); font-weight: 700;">✓</span>
              <span style="font-size: 14px; color: var(--text-secondary);">${c}</span>
            </li>
          `).join('')}
        </ul>
      </div>

      <div style="text-align: center; padding-top: 20px; border-top: 1px solid var(--border);">
        <p style="font-size: 12px; color: var(--text-muted);">Questions about the methodology? Contact us at research@rationaloptimistsociety.com</p>
      </div>
    </div>
  `;

  document.getElementById('modal-overlay').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function shareInnovator50() {
  const meta = INNOVATOR_50_META;
  const text = `Check out The ROS Innovator 50 — ${meta.year} Edition. The definitive ranking of frontier technology's most promising companies.`;
  const url = window.location.origin + window.location.pathname + '#innovator50';

  if (navigator.share) {
    navigator.share({ title: meta.title, text, url });
  } else {
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
    window.open(twitterUrl, '_blank');
  }
}

function shareInnovator50Entry(rank, company) {
  const meta = INNOVATOR_50_META;
  const text = `${company} is ranked #${rank} in The ROS Innovator 50 — ${meta.year} Edition.`;
  const url = window.location.origin + window.location.pathname + `?highlight=${encodeURIComponent(company)}#innovator50`;

  if (navigator.share) {
    navigator.share({ title: `${company} — ROS Innovator 50`, text, url });
  } else {
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
    window.open(twitterUrl, '_blank');
  }
}

// ═══════════════════════════════════════════════════════
// ANOMALY ALERT CARDS - "HOT THIS WEEK"
// ═══════════════════════════════════════════════════════
function initAnomalyAlerts() {
  const grid = document.getElementById('anomaly-grid');
  if (!grid) return;

  // Detect companies with converging signals
  function detectAnomalies() {
    const anomalies = [];
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    COMPANIES.forEach(company => {
      const signals = [];

      // Check recent news/funding
      if (typeof NEWS_FEED !== 'undefined') {
        const recentNews = NEWS_FEED.filter(n =>
          n.company === company.name &&
          new Date(n.date) > thirtyDaysAgo
        );
        recentNews.forEach(n => {
          if (n.category === 'funding') {
            signals.push({ type: 'funding', text: n.headline, impact: n.impact, date: n.date });
          } else if (n.category === 'contract') {
            signals.push({ type: 'contract', text: n.headline, impact: n.impact, date: n.date });
          } else if (n.category === 'milestone') {
            signals.push({ type: 'milestone', text: n.headline, impact: n.impact, date: n.date });
          } else if (n.category === 'partnership') {
            signals.push({ type: 'partnership', text: n.headline, impact: n.impact, date: n.date });
          }
        });
      }

      // Check alt data signals (hiring velocity)
      if (typeof ALT_DATA_SIGNALS !== 'undefined') {
        const altData = ALT_DATA_SIGNALS.find(a => a.company === company.name);
        if (altData) {
          if (altData.hiringVelocity === 'surging') {
            signals.push({ type: 'hiring', text: `Hiring velocity: ${altData.hiringVelocity}`, impact: 'high' });
          } else if (altData.hiringVelocity === 'growing') {
            signals.push({ type: 'hiring', text: `Hiring velocity: ${altData.hiringVelocity}`, impact: 'medium' });
          }
          if (altData.signalStrength >= 8) {
            signals.push({ type: 'momentum', text: `Signal strength: ${altData.signalStrength}/10`, impact: 'high' });
          }
        }
      }

      // Check government contracts
      if (typeof GOV_CONTRACTS !== 'undefined') {
        const recentContracts = GOV_CONTRACTS.filter(c =>
          c.company === company.name &&
          c.date && new Date(c.date) > thirtyDaysAgo
        );
        recentContracts.forEach(c => {
          signals.push({ type: 'govContract', text: `${c.agency}: ${c.type} - ${c.amount}`, impact: 'high', date: c.date });
        });
      }

      // Check recent events on company
      if (company.recentEvent && company.recentEvent.date) {
        const eventDate = new Date(company.recentEvent.date);
        if (eventDate > thirtyDaysAgo) {
          signals.push({ type: 'event', text: company.recentEvent.text, impact: 'medium', date: company.recentEvent.date });
        }
      }

      // Check if company has IPO signal
      if (company.signal === 'IPO Filing' || company.signal === 'IPO Candidate') {
        signals.push({ type: 'ipo', text: company.signal, impact: 'high' });
      }

      // Deduplicate signals by type
      const uniqueTypes = [...new Set(signals.map(s => s.type))];

      if (uniqueTypes.length >= 3) {
        anomalies.push({
          company,
          signals,
          uniqueSignalCount: uniqueTypes.length,
          highImpactCount: signals.filter(s => s.impact === 'high').length,
          score: uniqueTypes.length * 2 + signals.filter(s => s.impact === 'high').length
        });
      }
    });

    // Sort by score (descending)
    return anomalies.sort((a, b) => b.score - a.score).slice(0, 8);
  }

  const anomalies = detectAnomalies();

  if (anomalies.length === 0) {
    grid.innerHTML = '<div style="text-align: center; padding: 40px; color: var(--text-muted);">No significant signal convergence detected this period.</div>';
    return;
  }

  const signalIcons = {
    funding: { icon: '💰', label: 'Funding' },
    contract: { icon: '📄', label: 'Contract' },
    govContract: { icon: '🏛️', label: 'Gov Contract' },
    milestone: { icon: '🎯', label: 'Milestone' },
    hiring: { icon: '👥', label: 'Hiring' },
    momentum: { icon: '📈', label: 'Momentum' },
    partnership: { icon: '🤝', label: 'Partnership' },
    event: { icon: '⚡', label: 'Event' },
    ipo: { icon: '🔔', label: 'IPO Signal' }
  };

  grid.innerHTML = anomalies.map((a, i) => {
    const sectorInfo = SECTORS[a.company.sector] || { icon: '📦', color: '#6b7280' };
    const uniqueTypes = [...new Set(a.signals.map(s => s.type))];
    const signalBadges = uniqueTypes.map(t => {
      const info = signalIcons[t] || { icon: '📊', label: t };
      return `<span class="anomaly-signal-badge">${info.icon} ${info.label}</span>`;
    }).join('');

    const latestSignal = a.signals[0];

    return `
      <div class="anomaly-card ${i < 3 ? 'top-anomaly' : ''}" onclick="openCompanyModal('${a.company.name.replace(/'/g, "\\'")}')">
        <div class="anomaly-flame-badge">🔥 ${a.uniqueSignalCount} Signals</div>
        <div class="anomaly-header">
          <div class="anomaly-company">
            <span class="anomaly-company-name">${a.company.name}</span>
            <span class="anomaly-sector" style="color: ${sectorInfo.color}">${sectorInfo.icon} ${a.company.sector}</span>
          </div>
          ${a.company.valuation ? `<span class="anomaly-valuation">${a.company.valuation}</span>` : ''}
        </div>
        <div class="anomaly-signals">
          ${signalBadges}
        </div>
        <div class="anomaly-summary">
          ${latestSignal ? latestSignal.text : 'Multiple converging signals detected'}
        </div>
        <div class="anomaly-footer">
          <span class="anomaly-impact ${a.highImpactCount >= 2 ? 'high' : 'medium'}">${a.highImpactCount} high-impact signals</span>
          <span class="anomaly-action">View Details →</span>
        </div>
      </div>
    `;
  }).join('');
}

// ═══════════════════════════════════════════════════════
// PHASE 3: REAL-TIME INTELLIGENCE FEED
// ═══════════════════════════════════════════════════════
function initIntelFeed() {
  if (typeof NEWS_FEED === 'undefined') return;
  const newsPanel = document.getElementById('feed-news-panel');
  const storiesPanel = document.getElementById('feed-stories-panel');
  if (!newsPanel) return;

  // Populate sector filter
  const sectorFilter = document.getElementById('feed-sector');
  if (sectorFilter) {
    const sectors = [...new Set(NEWS_FEED.map(n => n.sector))].sort();
    sectors.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      sectorFilter.appendChild(opt);
    });
  }

  // Tab switching
  document.querySelectorAll('.feed-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.feed-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const panel = tab.dataset.feed;
      newsPanel.style.display = panel === 'news' ? '' : 'none';
      storiesPanel.style.display = panel === 'stories' ? '' : 'none';
    });
  });

  function renderNews() {
    const cat = document.getElementById('feed-category')?.value || 'all';
    const sec = document.getElementById('feed-sector')?.value || 'all';
    const imp = document.getElementById('feed-impact')?.value || 'all';

    let items = [...NEWS_FEED].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (cat !== 'all') items = items.filter(n => n.category === cat);
    if (sec !== 'all') items = items.filter(n => n.sector === sec);
    if (imp !== 'all') items = items.filter(n => n.impact === imp);

    // XSS-safe: every interpolated field comes from third-party RSS and
    // must be escaped. Company names are also run through escapeAttr for
    // the inline onclick handler payload.
    newsPanel.innerHTML = items.length === 0
      ? '<div style="padding:30px; text-align:center; color:var(--text-muted)">No news items match your filters.</div>'
      : items.map(n => {
          const safeCompany  = escapeHtml(n.company || '');
          const safeHeadline = escapeHtml(n.headline || '');
          const safeSummary  = escapeHtml(n.summary || '');
          const safeAnalysis = escapeHtml(n.rosAnalysis || '');
          const safeAuthor   = escapeHtml(n.analysisAuthor || '');
          const safeCategory = escapeHtml(n.category || '');
          const safeSource   = escapeHtml(n.source || '');
          const safeImpact   = escapeHtml(n.impact || '');
          const attrCompany  = escapeAttr((n.company || '').replace(/'/g, "\\'"));
          return `
        <div class="feed-item ${safeAnalysis ? 'has-analysis' : ''}">
          <div class="feed-date">${formatFeedDate(n.date)}</div>
          <div class="feed-content">
            <div class="feed-headline">
              <span class="feed-company-link" onclick="openCompanyModal('${attrCompany}')">${safeCompany}</span>: ${safeHeadline}
            </div>
            <div class="feed-summary">${safeSummary}</div>
            ${safeAnalysis ? `
              <div class="feed-ros-analysis">
                <div class="ros-analysis-header">
                  <span class="ros-analysis-badge">💡 ROS Analysis</span>
                  ${safeAuthor ? `<span class="ros-analysis-author">by ${safeAuthor}</span>` : ''}
                </div>
                <div class="ros-analysis-text">${safeAnalysis}</div>
              </div>
            ` : ''}
            <div class="feed-meta">
              <span class="feed-category-tag ${safeCategory}">${safeCategory}</span>
              <span class="feed-source">${safeSource}</span>
            </div>
          </div>
          <div class="feed-impact">
            <span class="feed-impact-badge ${safeImpact}">${safeImpact}</span>
          </div>
        </div>
      `;
        }).join('');
  }

  function renderStoryLeads() {
    if (!storiesPanel) return;
    if (typeof STORY_LEADS === 'undefined') { storiesPanel.innerHTML = ''; return; }
    storiesPanel.innerHTML = STORY_LEADS.map(s => `
      <div class="story-lead-card">
        <div class="story-lead-header">
          <div class="story-lead-title">${s.title}</div>
          <span class="story-lead-confidence ${s.confidence}">${s.confidence} confidence</span>
        </div>
        <div class="story-lead-desc">${s.description}</div>
        <div class="story-lead-signals">
          ${(s.signals || []).map(sig => `<span class="story-signal-tag">${sig}</span>`).join('')}
        </div>
        <div class="story-lead-companies">
          ${(s.companies || []).map(c => `<span class="story-company-chip" onclick="openCompanyModal('${c.replace(/'/g, "\\'")}')">${c}</span>`).join('')}
        </div>
      </div>
    `).join('');
  }

  function formatFeedDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${months[d.getMonth()]} ${d.getDate()}`;
  }

  renderNews();
  renderStoryLeads();
  document.getElementById('feed-category')?.addEventListener('change', renderNews);
  document.getElementById('feed-sector')?.addEventListener('change', renderNews);
  document.getElementById('feed-impact')?.addEventListener('change', renderNews);
}

// ═══════════════════════════════════════════════════════
// PHASE 3: EXPORTABLE SECTOR REPORTS (PDF)
// ═══════════════════════════════════════════════════════
function initSectorReports() {
  const grid = document.getElementById('reports-grid');
  if (!grid) return;

  const sectorList = Object.keys(SECTORS).sort();

  function reportCardHTML(sector) {
    const info = SECTORS[sector] || {};
    const companies = COMPANIES.filter(c => c.sector === sector);

    return `
      <div class="report-card" onclick="generateSectorPDF('${sector.replace(/'/g, "\\'")}')">
        <div class="report-card-icon">${info.icon || '\u{1F4CA}'}</div>
        <div class="report-card-sector">${sector}</div>
        <div class="report-card-stats">${companies.length} companies \u00b7 ${info.trend || 'Tracking'}</div>
        <button class="report-card-btn">\u{1F4C4} Generate PDF</button>
      </div>
    `;
  }

  const REPORTS_INITIAL_COUNT = 12;
  const REPORTS_STEP_SIZE = 12;
  let reportsShownCount = REPORTS_INITIAL_COUNT;

  function renderReports() {
    const total = sectorList.length;
    const visible = sectorList.slice(0, reportsShownCount);
    let html = visible.map(reportCardHTML).join('');
    const remaining = total - reportsShownCount;
    if (total > REPORTS_INITIAL_COUNT) {
      if (remaining > 0) {
        const nextBatch = Math.min(REPORTS_STEP_SIZE, remaining);
        html += `<div class="paginated-list-actions"><button class="show-more-btn" type="button" data-reports-action="show-more">Show ${nextBatch} more reports <span class="show-more-count">(${remaining} remaining)</span></button></div>`;
      } else {
        html += `<div class="paginated-list-actions"><button class="show-more-btn show-less-btn" type="button" data-reports-action="show-less">Show less</button></div>`;
      }
    }
    grid.innerHTML = html;
    const btn = grid.querySelector('[data-reports-action]');
    if (btn) {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('data-reports-action') === 'show-more') {
          reportsShownCount = Math.min(reportsShownCount + REPORTS_STEP_SIZE, total);
        } else {
          reportsShownCount = REPORTS_INITIAL_COUNT;
          grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        renderReports();
      });
    }
  }

  renderReports();
}

function generateSectorPDF(sectorName) {
  if (typeof window.jspdf === 'undefined') {
    alert('PDF library is still loading. Please try again in a moment.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 20;
  const contentW = pageW - margin * 2;
  let y = margin;

  const sectorInfo = SECTORS[sectorName] || {};
  const companies = COMPANIES.filter(c => c.sector === sectorName);
  const topCompanies = [...companies].sort((a, b) => {
    const sa = getInnovatorScore(a.name);
    const sb = getInnovatorScore(b.name);
    return ((sb ? sb.composite : 0) - (sa ? sa.composite : 0));
  });

  // Helper
  function addText(text, size, style, color, maxW) {
    doc.setFontSize(size);
    doc.setFont('helvetica', style || 'normal');
    doc.setTextColor(...(color || [240, 240, 250]));
    const lines = doc.splitTextToSize(text, maxW || contentW);
    if (y + lines.length * size * 0.45 > 280) { doc.addPage(); y = margin; }
    doc.text(lines, margin, y);
    y += lines.length * size * 0.45 + 2;
    return lines.length;
  }

  function addLine() {
    doc.setDrawColor(60, 60, 60);
    doc.line(margin, y, pageW - margin, y);
    y += 4;
  }

  // Page background
  doc.setFillColor(10, 10, 10);
  doc.rect(0, 0, pageW, 297, 'F');

  // Header
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 107, 44);
  doc.text('ROS INNOVATORS LEAGUE', margin, y);
  doc.setTextColor(120, 120, 130);
  doc.text('Sector Intelligence Report', pageW - margin, y, { align: 'right' });
  y += 8;

  addLine();

  // Sector title
  addText(`${sectorInfo.icon || ''} ${sectorName}`, 22, 'bold', [255, 255, 255]);
  y += 2;
  addText(`${companies.length} companies tracked \u00b7 Generated ${new Date().toLocaleDateString()}`, 10, 'normal', [140, 140, 150]);
  y += 4;

  // Sector overview
  if (sectorInfo.description) {
    addText('SECTOR OVERVIEW', 11, 'bold', [255, 107, 44]);
    y += 1;
    addText(sectorInfo.description, 10, 'normal', [200, 200, 210]);
    y += 4;
  }

  addText(`Trend: ${sectorInfo.trend || 'N/A'}`, 10, 'normal', [160, 160, 170]);
  y += 6;

  addLine();

  // Top companies by Innovator Score
  addText('TOP COMPANIES BY INNOVATOR SCORE\u2122', 11, 'bold', [255, 107, 44]);
  y += 3;

  topCompanies.slice(0, 10).forEach((c, i) => {
    if (y > 265) { doc.addPage(); doc.setFillColor(10, 10, 10); doc.rect(0, 0, pageW, 297, 'F'); y = margin; }
    const score = getInnovatorScore(c.name);
    const composite = score ? score.composite.toFixed(0) : '--';
    const tier = score ? score.tier : '';

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(240, 240, 250);
    doc.text(`${i + 1}. ${c.name}`, margin, y);

    const tierColor = tier === 'elite' ? [34, 197, 94] : tier === 'strong' ? [59, 130, 246] : tier === 'promising' ? [245, 158, 11] : [150, 150, 160];
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...tierColor);
    doc.text(`${composite} IS\u2122`, pageW - margin, y, { align: 'right' });
    y += 5;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(160, 160, 170);
    doc.text(`${c.valuation || 'N/A'} \u00b7 ${c.location || 'N/A'} \u00b7 ${c.stage || 'N/A'}`, margin + 4, y);
    y += 4;

    if (c.thesis) {
      const thesisLines = doc.splitTextToSize(c.thesis, contentW - 8);
      doc.setFontSize(8);
      doc.setTextColor(140, 140, 150);
      doc.text(thesisLines.slice(0, 2), margin + 4, y);
      y += thesisLines.slice(0, 2).length * 3.5 + 3;
    }
    y += 2;
  });

  // Funding overview
  if (y > 220) { doc.addPage(); doc.setFillColor(10, 10, 10); doc.rect(0, 0, pageW, 297, 'F'); y = margin; }
  addLine();
  addText('FUNDING LANDSCAPE', 11, 'bold', [255, 107, 44]);
  y += 2;

  const valuationBuckets = { '$10B+': 0, '$1B-$10B': 0, '$100M-$1B': 0, '<$100M': 0 };
  companies.forEach(c => {
    const val = parseValuation(c.valuation);
    if (val >= 10000) valuationBuckets['$10B+']++;
    else if (val >= 1000) valuationBuckets['$1B-$10B']++;
    else if (val >= 100) valuationBuckets['$100M-$1B']++;
    else valuationBuckets['<$100M']++;
  });

  Object.entries(valuationBuckets).forEach(([bucket, count]) => {
    addText(`${bucket}: ${count} companies`, 9, 'normal', [180, 180, 190]);
  });
  y += 4;

  // Gov contract companies in sector
  if (typeof GOV_CONTRACTS !== 'undefined') {
    const govCompanies = GOV_CONTRACTS.filter(g => {
      const comp = COMPANIES.find(c => c.name === g.company);
      return comp && comp.sector === sectorName;
    });
    if (govCompanies.length > 0) {
      addLine();
      addText('GOVERNMENT CONTRACTS', 11, 'bold', [255, 107, 44]);
      y += 2;
      addText(`${govCompanies.length} companies with federal contracts in this sector`, 9, 'normal', [180, 180, 190]);
      y += 2;
      govCompanies.slice(0, 5).forEach(g => {
        addText(`\u2022 ${g.company}: $${g.totalGovValue} \u00b7 ${g.agencies.slice(0, 3).join(', ')}`, 9, 'normal', [160, 160, 170]);
      });
      y += 4;
    }
  }

  // Footer
  if (y > 265) { doc.addPage(); doc.setFillColor(10, 10, 10); doc.rect(0, 0, pageW, 297, 'F'); y = margin; }
  y = 280;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(80, 80, 90);
  doc.text('The ROS Innovators League \u00b7 Rational Optimist Society \u00b7 For informational purposes only', pageW / 2, y, { align: 'center' });

  // Save
  doc.save(`TIL_${sectorName.replace(/[^a-zA-Z0-9]/g, '_')}_Report.pdf`);
}

// ═══════════════════════════════════════════════════════════════════════════
// HISTORICAL TRACKING (Time-Series Intelligence)
// ═══════════════════════════════════════════════════════════════════════════
function initHistoricalTracking() {
  if (typeof HISTORICAL_TRACKING === 'undefined') return;

  const companySelect = document.getElementById('historical-company');
  const metricSelect = document.getElementById('historical-metric');
  const chartContainer = document.getElementById('historical-chart');
  const timelineContainer = document.getElementById('historical-timeline');

  if (!companySelect || !chartContainer) return;

  // Populate company dropdown
  const companies = Object.keys(HISTORICAL_TRACKING);
  companies.forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    companySelect.appendChild(opt);
  });

  function renderChart() {
    const company = companySelect.value;
    const metric = metricSelect?.value || 'valuation';

    if (!company || !HISTORICAL_TRACKING[company]) {
      chartContainer.innerHTML = '<div class="historical-placeholder">Select a company to view historical data</div>';
      if (timelineContainer) timelineContainer.innerHTML = '';
      return;
    }

    const data = HISTORICAL_TRACKING[company];
    let chartData, yLabel, formatValue;

    switch (metric) {
      case 'valuation':
        chartData = data.valuations || [];
        yLabel = 'Valuation ($B)';
        formatValue = v => '$' + v + 'B';
        break;
      case 'funding':
        chartData = data.funding || [];
        yLabel = 'Cumulative Funding ($B)';
        formatValue = v => '$' + v + 'B';
        break;
      case 'headcount':
        chartData = data.headcount || [];
        yLabel = 'Employees';
        formatValue = v => v.toLocaleString();
        break;
    }

    if (chartData.length === 0) {
      chartContainer.innerHTML = '<div class="historical-placeholder">No data available for this metric</div>';
      return;
    }

    // Calculate chart dimensions
    const maxValue = Math.max(...chartData.map(d => d.value || d.cumulative || d.count));
    const minValue = Math.min(...chartData.map(d => d.value || d.cumulative || d.count));
    const range = maxValue - minValue || 1;

    // Create SVG chart
    const width = chartContainer.clientWidth || 800;
    const height = 300;
    const padding = { top: 20, right: 60, bottom: 60, left: 80 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    // Build points for line chart
    const points = chartData.map((d, i) => {
      const x = padding.left + (i / (chartData.length - 1 || 1)) * chartWidth;
      const val = d.value || d.cumulative || d.count;
      const y = padding.top + chartHeight - ((val - minValue) / range) * chartHeight;
      return { x, y, val, date: d.date, event: d.event || d.round };
    });

    const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

    chartContainer.innerHTML = `
      <svg width="${width}" height="${height}" class="historical-svg">
        <!-- Grid lines -->
        ${[0, 0.25, 0.5, 0.75, 1].map(pct => {
          const y = padding.top + (1 - pct) * chartHeight;
          const val = minValue + pct * range;
          return `
            <line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="var(--border)" stroke-dasharray="4"/>
            <text x="${padding.left - 10}" y="${y + 4}" fill="var(--text-muted)" font-size="11" text-anchor="end">${formatValue(val.toFixed(1))}</text>
          `;
        }).join('')}

        <!-- Axis labels -->
        <text x="${padding.left + chartWidth / 2}" y="${height - 10}" fill="var(--text-muted)" font-size="12" text-anchor="middle">Time</text>
        <text x="15" y="${padding.top + chartHeight / 2}" fill="var(--text-muted)" font-size="12" text-anchor="middle" transform="rotate(-90, 15, ${padding.top + chartHeight / 2})">${yLabel}</text>

        <!-- Line path -->
        <path d="${pathD}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>

        <!-- Data points -->
        ${points.map(p => `
          <circle cx="${p.x}" cy="${p.y}" r="6" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>
          <text x="${p.x}" y="${p.y - 15}" fill="var(--text-primary)" font-size="11" text-anchor="middle" font-weight="600">${formatValue(p.val)}</text>
        `).join('')}

        <!-- X axis labels -->
        ${points.map(p => `
          <text x="${p.x}" y="${height - padding.bottom + 20}" fill="var(--text-muted)" font-size="10" text-anchor="middle">${p.date}</text>
          <text x="${p.x}" y="${height - padding.bottom + 35}" fill="var(--text-secondary)" font-size="9" text-anchor="middle">${p.event || ''}</text>
        `).join('')}
      </svg>
    `;

    // Render timeline below
    if (timelineContainer) {
      timelineContainer.innerHTML = `
        <div class="historical-timeline-header">
          <h4>${company} Timeline</h4>
        </div>
        <div class="historical-timeline-events">
          ${chartData.map(d => {
            const val = d.value || d.cumulative || d.count;
            return `
              <div class="timeline-event">
                <span class="timeline-date">${d.date}</span>
                <span class="timeline-marker"></span>
                <span class="timeline-label">${d.event || d.round || 'Update'}</span>
                <span class="timeline-value">${formatValue(val)}</span>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  companySelect.addEventListener('change', renderChart);
  metricSelect?.addEventListener('change', renderChart);

  // Initial render with first company
  if (companies.length > 0) {
    companySelect.value = companies[0];
    renderChart();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// WORLD-CLASS INTELLIGENCE PLATFORM FEATURES
// Inspired by: Bloomberg Terminal, PitchBook, S&P CapIQ, AlphaSense, Tegus
// ═══════════════════════════════════════════════════════════════════════════

// ─── BLOOMBERG-STYLE COMMAND BAR (⌘K / Ctrl+K) ───
function initCommandBar() {
  // Create command bar overlay
  const overlay = document.createElement('div');
  overlay.className = 'command-bar-overlay';
  overlay.id = 'command-bar-overlay';
  overlay.innerHTML = `
    <div class="command-bar">
      <div class="command-bar-header">
        <svg class="command-bar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
        </svg>
        <input type="text" class="command-bar-input" id="command-bar-input" placeholder="Search companies, actions, or type a command..." autocomplete="off">
        <div class="command-bar-kbd">
          <kbd>ESC</kbd>
        </div>
      </div>
      <div class="command-bar-results" id="command-bar-results"></div>
      <div class="command-bar-footer">
        <div class="command-bar-footer-tips">
          <span class="command-bar-footer-tip"><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span class="command-bar-footer-tip"><kbd>↵</kbd> select</span>
          <span class="command-bar-footer-tip"><kbd>/</kbd> search</span>
        </div>
        <span>Powered by ROS Intelligence</span>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const input = document.getElementById('command-bar-input');
  const results = document.getElementById('command-bar-results');
  let selectedIndex = 0;
  let currentResults = [];

  function openCommandBar() {
    overlay.classList.add('active');
    input.value = '';
    input.focus();
    renderDefaultResults();
  }

  function closeCommandBar() {
    overlay.classList.remove('active');
    selectedIndex = 0;
  }

  function renderDefaultResults() {
    if (typeof COMMAND_BAR_ACTIONS === 'undefined') return;

    const grouped = {};
    COMMAND_BAR_ACTIONS.forEach(action => {
      if (!grouped[action.category]) grouped[action.category] = [];
      grouped[action.category].push(action);
    });

    let html = '';
    Object.entries(grouped).forEach(([category, actions]) => {
      html += `<div class="command-bar-section">
        <div class="command-bar-section-title">${category}</div>
        ${actions.map((a, i) => `
          <div class="command-bar-item" data-action="${a.id}" data-index="${i}">
            <div class="command-bar-item-icon">${a.icon}</div>
            <div class="command-bar-item-content">
              <div class="command-bar-item-title">${a.title}</div>
            </div>
            <div class="command-bar-item-action"><kbd>${a.shortcut}</kbd></div>
          </div>
        `).join('')}
      </div>`;
    });
    results.innerHTML = html;
    currentResults = COMMAND_BAR_ACTIONS;
  }

  function renderSearchResults(query) {
    if (!query) {
      renderDefaultResults();
      return;
    }

    const q = query.toLowerCase();

    // Search companies
    const matchedCompanies = COMPANIES.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.sector.toLowerCase().includes(q) ||
      (c.tags && c.tags.some(t => t.toLowerCase().includes(q)))
    ).slice(0, 8);

    // Search actions
    const matchedActions = typeof COMMAND_BAR_ACTIONS !== 'undefined'
      ? COMMAND_BAR_ACTIONS.filter(a => a.title.toLowerCase().includes(q))
      : [];

    let html = '';

    if (matchedCompanies.length > 0) {
      html += `<div class="command-bar-section">
        <div class="command-bar-section-title">Companies</div>
        ${matchedCompanies.map((c, i) => {
          const sectorInfo = SECTORS[c.sector] || { icon: '📦', color: '#6b7280' };
          return `
            <div class="command-bar-item" data-company="${c.name}" data-index="${i}">
              <div class="command-bar-item-icon" style="background: ${sectorInfo.color}20;">${sectorInfo.icon}</div>
              <div class="command-bar-item-content">
                <div class="command-bar-item-title">${c.name}</div>
                <div class="command-bar-item-meta">
                  <span>${c.sector}</span>
                  ${c.signal === 'hot' ? '<span class="command-bar-item-tag">HOT</span>' : ''}
                  ${c.valuation ? `<span>${c.valuation}</span>` : ''}
                </div>
              </div>
              <div class="command-bar-item-action">View →</div>
            </div>
          `;
        }).join('')}
      </div>`;
    }

    if (matchedActions.length > 0) {
      html += `<div class="command-bar-section">
        <div class="command-bar-section-title">Actions</div>
        ${matchedActions.map((a, i) => `
          <div class="command-bar-item" data-action="${a.id}" data-index="${i + matchedCompanies.length}">
            <div class="command-bar-item-icon">${a.icon}</div>
            <div class="command-bar-item-content">
              <div class="command-bar-item-title">${a.title}</div>
            </div>
            <div class="command-bar-item-action"><kbd>${a.shortcut}</kbd></div>
          </div>
        `).join('')}
      </div>`;
    }

    if (html === '') {
      html = '<div class="command-bar-section"><div style="padding: 20px; text-align: center; color: var(--text-muted);">No results found</div></div>';
    }

    results.innerHTML = html;
    currentResults = [...matchedCompanies, ...matchedActions];
    selectedIndex = 0;
    updateSelection();
  }

  function updateSelection() {
    const items = results.querySelectorAll('.command-bar-item');
    items.forEach((item, i) => {
      item.classList.toggle('selected', i === selectedIndex);
    });
  }

  function executeAction(actionId) {
    closeCommandBar();
    switch(actionId) {
      case 'search':
        document.getElementById('company-search')?.focus();
        break;
      case 'innovator50':
        document.getElementById('innovator50')?.scrollIntoView({ behavior: 'smooth' });
        document.getElementById('i50-toggle')?.click();
        break;
      case 'signals':
        toggleSignalsPanel();
        break;
      case 'screener':
        document.getElementById('smart-screener')?.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'watchlist':
        document.getElementById('pro-watchlist')?.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'map':
        document.getElementById('map')?.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'investors':
        window.location.href = 'investors.html';
        break;
      case 'insights':
        window.location.href = 'visualizations.html';
        break;
      case 'export':
        exportCurrentView();
        break;
      default:
        const sector = Object.keys(SECTORS).find(s => actionId.includes(s.toLowerCase()));
        if (sector) {
          document.getElementById('sector-filter').value = sector;
          applyFilters();
        }
    }
  }

  // Event listeners
  input.addEventListener('input', (e) => {
    renderSearchResults(e.target.value);
  });

  input.addEventListener('keydown', (e) => {
    const items = results.querySelectorAll('.command-bar-item');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = Math.min(selectedIndex + 1, items.length - 1);
      updateSelection();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = Math.max(selectedIndex - 1, 0);
      updateSelection();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = items[selectedIndex];
      if (selected) {
        if (selected.dataset.company) {
          closeCommandBar();
          openCompanyModal(selected.dataset.company);
        } else if (selected.dataset.action) {
          executeAction(selected.dataset.action);
        }
      }
    } else if (e.key === 'Escape') {
      closeCommandBar();
    }
  });

  results.addEventListener('click', (e) => {
    const item = e.target.closest('.command-bar-item');
    if (item) {
      if (item.dataset.company) {
        closeCommandBar();
        openCompanyModal(item.dataset.company);
      } else if (item.dataset.action) {
        executeAction(item.dataset.action);
      }
    }
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeCommandBar();
  });

  // Global keyboard shortcut
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      openCommandBar();
    }
    // Quick shortcuts when command bar is closed
    if (!overlay.classList.contains('active')) {
      if (e.key === '/' && !e.target.matches('input, textarea')) {
        e.preventDefault();
        openCommandBar();
      }
    }
  });

  // Expose globally
  window.openCommandBar = openCommandBar;
  window.closeCommandBar = closeCommandBar;
}

// ─── PITCHBOOK-STYLE SIGNALS PANEL ───
// Shared source-of-truth for the Live Signals data (prefers the auto-updated,
// quality-gated feed from scripts/aggregate_news.js; falls back to the static seed).
function getSignalsSource() {
  if (typeof COMPANY_SIGNALS_AUTO !== 'undefined' && Array.isArray(COMPANY_SIGNALS_AUTO) && COMPANY_SIGNALS_AUTO.length > 0) {
    return COMPANY_SIGNALS_AUTO;
  }
  if (typeof COMPANY_SIGNALS !== 'undefined' && Array.isArray(COMPANY_SIGNALS)) {
    return COMPANY_SIGNALS;
  }
  return [];
}

function initSignalsPanel() {
  const signalsSrc = getSignalsSource();
  if (signalsSrc.length === 0) return;

  // Create signals panel
  const panel = document.createElement('div');
  panel.className = 'signals-panel';
  panel.id = 'signals-panel';
  panel.innerHTML = `
    <div class="signals-panel-header">
      <div class="signals-panel-title">
        <h3>Live Signals</h3>
        <span class="signals-badge">${signalsSrc.filter(s => s.unread).length} NEW</span>
      </div>
      <button class="signals-panel-close" onclick="toggleSignalsPanel()">×</button>
    </div>
    <div class="signals-filters">
      <button class="signal-filter-btn active" data-filter="all">All</button>
      <button class="signal-filter-btn" data-filter="funding">💰 Funding</button>
      <button class="signal-filter-btn" data-filter="contract">📋 Contracts</button>
      <button class="signal-filter-btn" data-filter="hire">👔 Hires</button>
      <button class="signal-filter-btn" data-filter="patent">📜 Patents</button>
      <button class="signal-filter-btn" data-filter="news">📰 News</button>
    </div>
    <div class="signals-list" id="signals-list"></div>
  `;
  document.body.appendChild(panel);

  // Add toggle button to nav
  const navLinks = document.querySelector('.nav-links');
  if (navLinks) {
    const signalsBtn = document.createElement('button');
    signalsBtn.className = 'signals-toggle-btn';
    signalsBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
      </svg>
      Signals
      <span class="signal-count">${signalsSrc.filter(s => s.unread).length}</span>
    `;
    signalsBtn.onclick = toggleSignalsPanel;
    const navCta = Array.from(navLinks.children).find(el => el.classList.contains('nav-cta'));
    if (navCta) {
      navLinks.insertBefore(signalsBtn, navCta);
    } else {
      navLinks.appendChild(signalsBtn);
    }
  }

  renderSignals('all');

  // Filter buttons
  panel.querySelectorAll('.signal-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      panel.querySelectorAll('.signal-filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderSignals(btn.dataset.filter);
    });
  });
}

function renderSignals(filter) {
  const list = document.getElementById('signals-list');
  if (!list) return;
  const signalsSrc = getSignalsSource();
  if (signalsSrc.length === 0) return;

  // QUALITY GATE: always filter out LOW-impact signals from the panel.
  // LOW signals have historically included garbage (shopping articles,
  // misattributed company names, tangential news). Only HIGH + MEDIUM reach users.
  const quality = signalsSrc.filter(s => s.impact === 'high' || s.impact === 'medium');
  const signals = filter === 'all'
    ? quality
    : quality.filter(s => s.type === filter);

  const iconMap = {
    funding: '💰',
    contract: '📋',
    hire: '👔',
    patent: '📜',
    news: '📰',
    ipo: '🚀'
  };

  list.innerHTML = signals.map(s => `
    <div class="signal-item ${s.unread ? 'unread' : ''}" onclick="handleSignalClick('${s.company}')">
      <div class="signal-icon ${s.type}">${iconMap[s.type] || '📡'}</div>
      <div class="signal-content">
        <div class="signal-headline">
          <span class="signal-company">${s.company}</span>: ${s.headline}
        </div>
        <div class="signal-meta">
          <span class="signal-time">🕐 ${s.time}</span>
          <span class="signal-source">via ${s.source}</span>
          <span class="signal-impact ${s.impact}">${s.impact.toUpperCase()}</span>
        </div>
      </div>
    </div>
  `).join('');
}

function toggleSignalsPanel() {
  const panel = document.getElementById('signals-panel');
  if (panel) panel.classList.toggle('open');
}

function handleSignalClick(companyName) {
  toggleSignalsPanel();
  openCompanyModal(companyName);
}

// ─── CRUNCHBASE-STYLE WATCHLIST WITH KANBAN ───
function initProWatchlist() {
  const section = document.getElementById('pro-watchlist');
  if (!section || typeof WATCHLIST_COLUMNS === 'undefined') return;

  const kanban = section.querySelector('.watchlist-kanban');
  if (!kanban) return;

  // Get watchlist from localStorage
  function getWatchlist() {
    try { return JSON.parse(localStorage.getItem('til-pro-watchlist') || '{}'); } catch(e) { console.warn('[TIL] Failed to load watchlist:', e); return {}; }
  }

  function saveWatchlist(data) {
    try { localStorage.setItem('til-pro-watchlist', JSON.stringify(data)); } catch(e) { console.warn('[TIL] Storage full'); }
  }

  function renderKanban() {
    const watchlist = getWatchlist();

    kanban.innerHTML = WATCHLIST_COLUMNS.map(col => {
      const companies = watchlist[col.id] || [];
      return `
        <div class="kanban-column" data-column="${col.id}">
          <div class="kanban-column-header">
            <div class="kanban-column-title">
              <span>${col.icon}</span>
              <h4>${col.title}</h4>
              <span class="kanban-column-count">${companies.length}</span>
            </div>
          </div>
          <div class="kanban-cards" data-column="${col.id}">
            ${companies.map(name => {
              const company = COMPANIES.find(c => c.name === name);
              if (!company) return '';
              return `
                <div class="kanban-card" draggable="true" data-company="${name}">
                  <div class="kanban-card-header">
                    <span class="kanban-card-name">${name}</span>
                    <span class="kanban-card-sector">${company.sector}</span>
                  </div>
                  <div class="kanban-card-meta">
                    ${company.valuation ? `<span>💰 ${company.valuation}</span>` : ''}
                    ${company.signal === 'hot' ? '<span class="kanban-card-signal">🔥 Hot</span>' : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    // Add drag and drop
    initKanbanDragDrop();
  }

  function initKanbanDragDrop() {
    const cards = kanban.querySelectorAll('.kanban-card');
    const columns = kanban.querySelectorAll('.kanban-cards');

    cards.forEach(card => {
      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', card.dataset.company);
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
      });
      card.addEventListener('click', () => {
        openCompanyModal(card.dataset.company);
      });
    });

    columns.forEach(column => {
      column.addEventListener('dragover', (e) => {
        e.preventDefault();
        column.classList.add('drag-over');
      });
      column.addEventListener('dragleave', () => {
        column.classList.remove('drag-over');
      });
      column.addEventListener('drop', (e) => {
        e.preventDefault();
        column.classList.remove('drag-over');
        const companyName = e.dataTransfer.getData('text/plain');
        const newColumn = column.dataset.column;
        moveToColumn(companyName, newColumn);
      });
    });
  }

  function moveToColumn(companyName, columnId) {
    const watchlist = getWatchlist();

    // Remove from all columns
    WATCHLIST_COLUMNS.forEach(col => {
      if (watchlist[col.id]) {
        watchlist[col.id] = watchlist[col.id].filter(n => n !== companyName);
      }
    });

    // Add to new column
    if (!watchlist[columnId]) watchlist[columnId] = [];
    watchlist[columnId].push(companyName);

    saveWatchlist(watchlist);
    renderKanban();
  }

  // Add to watchlist function
  window.addToWatchlist = (companyName, column = 'watching') => {
    const watchlist = getWatchlist();
    if (!watchlist[column]) watchlist[column] = [];
    if (!watchlist[column].includes(companyName)) {
      watchlist[column].push(companyName);
      saveWatchlist(watchlist);
      renderKanban();
    }
  };

  // Update watchlist count in header
  function updateWatchlistCount() {
    const watchlist = getWatchlist();
    const total = Object.values(watchlist).reduce((sum, arr) => sum + arr.length, 0);
    const countEl = section.querySelector('.watchlist-count');
    if (countEl) countEl.textContent = total;
  }

  // Global function to add company from input
  window.addCompanyToWatchlist = () => {
    const input = document.getElementById('watchlist-add-input');
    if (!input || !input.value.trim()) return;

    const searchTerm = input.value.trim().toLowerCase();
    const company = COMPANIES.find(c => c.name.toLowerCase().includes(searchTerm));

    if (company) {
      const watchlist = getWatchlist();
      if (!watchlist['watching']) watchlist['watching'] = [];
      if (!watchlist['watching'].includes(company.name)) {
        watchlist['watching'].push(company.name);
        saveWatchlist(watchlist);
        renderKanban();
        updateWatchlistCount();
        input.value = '';
        // Show brief confirmation
        input.placeholder = `✓ Added ${company.name}`;
        setTimeout(() => { input.placeholder = 'Add company...'; }, 2000);
      } else {
        input.placeholder = 'Already in watchlist';
        input.value = '';
        setTimeout(() => { input.placeholder = 'Add company...'; }, 2000);
      }
    } else {
      input.placeholder = 'Company not found';
      input.value = '';
      setTimeout(() => { input.placeholder = 'Add company...'; }, 2000);
    }
  };

  // Global function to clear all watchlist
  window.clearAllWatchlist = () => {
    if (confirm('Clear all companies from your watchlist?')) {
      try { localStorage.removeItem('til-pro-watchlist'); } catch(e) { console.warn('[TIL] Storage error'); }
      renderKanban();
      updateWatchlistCount();
    }
  };

  // Handle enter key on input
  const addInput = document.getElementById('watchlist-add-input');
  if (addInput) {
    addInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') addCompanyToWatchlist();
    });
  }

  renderKanban();
  updateWatchlistCount();
}

// ─── BLOOMBERG-STYLE STATUS BAR ───
function initNetworkStatusBar() {
  const statusBar = document.createElement('div');
  statusBar.className = 'network-status-bar';
  statusBar.innerHTML = `
    <div class="network-status-left">
      <div class="network-status-item">
        <span class="network-status-dot"></span>
        <span>Live</span>
      </div>
      <div class="network-status-item">
        <span>📊 ${typeof COMPANIES !== 'undefined' ? COMPANIES.length : 0} companies</span>
      </div>
      <div class="network-status-item">
        <span>🔄 Updated ${typeof LAST_UPDATED !== 'undefined' ? LAST_UPDATED : 'today'}</span>
      </div>
      <div class="network-status-item">
        <span>📡 ${typeof COMPANY_SIGNALS !== 'undefined' ? COMPANY_SIGNALS.length : 0} signals</span>
      </div>
    </div>
    <div class="network-status-right">
      <div class="network-kbd-hint">
        <kbd>⌘</kbd><kbd>K</kbd> Quick search
      </div>
      <div class="network-kbd-hint">
        <kbd>G</kbd> Signals
      </div>
    </div>
  `;
  document.body.appendChild(statusBar);

  // Add padding to body to account for status bar
  document.body.style.paddingBottom = '28px';
}

// ─── EXPORT CURRENT VIEW ───
function exportCurrentView() {
  const visibleCards = document.querySelectorAll('.company-card:not([style*="display: none"])');
  const companies = [];

  visibleCards.forEach(card => {
    const name = card.querySelector('.card-name')?.textContent;
    if (name) {
      const company = COMPANIES.find(c => c.name === name);
      if (company) companies.push(company);
    }
  });

  if (companies.length === 0) {
    alert('No companies to export. Apply some filters first.');
    return;
  }

  // Create CSV
  const headers = ['Name', 'Sector', 'Location', 'Funding Stage', 'Total Raised', 'Valuation', 'Signal', 'Founder'];
  const rows = companies.map(c => [
    c.name,
    c.sector,
    c.location,
    c.fundingStage || '',
    c.totalRaised || '',
    c.valuation || '',
    c.signal || '',
    c.founder || ''
  ]);

  const csv = [headers.join(','), ...rows.map(r => r.map(v => `"${v}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `innovators-league-export-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── INITIALIZE ALL PREMIUM FEATURES ───
function initPremiumFeatures() {
  initCommandBar();
  initSignalsPanel();
  initProWatchlist();
  initNetworkStatusBar();
}

function showNotification(message) {
  const notification = document.createElement('div');
  notification.style.cssText = `
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--accent);
    color: #000;
    padding: 12px 24px;
    border-radius: 8px;
    font-weight: 500;
    z-index: 10000;
    animation: slideUp 0.3s ease;
  `;
  notification.textContent = message;
  document.body.appendChild(notification);

  setTimeout(() => {
    notification.style.animation = 'slideDown 0.3s ease';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SAVED SEARCHES + ALERT PREFERENCES (Supabase-backed)
// ═══════════════════════════════════════════════════════════════════════════════

// ─── SAVED SEARCHES ───

async function saveCurrentSearch() {
  if (typeof TILAuth === 'undefined' || !TILAuth.isLoggedIn()) {
    if (typeof TILAuth !== 'undefined') TILAuth.showAuthModal();
    return;
  }

  const filters = {
    search: document.getElementById('search-input')?.value || '',
    sector: document.getElementById('sector-filter')?.value || 'all',
    country: document.getElementById('country-filter')?.value || 'all',
    state: document.getElementById('state-filter')?.value || 'all',
    stage: document.getElementById('stage-filter')?.value || 'all',
    signal: document.getElementById('signal-filter')?.value || 'all',
    special: document.getElementById('special-filter')?.value || 'all',
    backed: document.getElementById('backed-filter')?.value || 'all',
    sort: document.getElementById('sort-filter')?.value || 'score'
  };

  // Check if any filter is actually applied
  const hasFilter = Object.entries(filters).some(([k, v]) => k === 'search' ? v.length > 0 : v !== 'all');
  if (!hasFilter) {
    showNotification('Apply some filters first, then save.');
    return;
  }

  const name = prompt('Name this search (e.g., "Defense Series B+"):');
  if (!name || !name.trim()) return;

  const client = TILAuth.getClient();
  if (!client) { showNotification('Not connected. Try again.'); return; }

  const { error } = await client
    .from('saved_searches')
    .insert({
      user_id: TILAuth.getUser().id,
      name: name.trim(),
      filters: filters
    });

  if (error) {
    console.error('[SavedSearch] Error:', error);
    showNotification('Failed to save search. Try again.');
  } else {
    showNotification('Search saved!');
    loadSavedSearches();
  }
}

async function loadSavedSearches() {
  const bar = document.getElementById('saved-searches-bar');
  const list = document.getElementById('saved-searches-list');
  if (!bar || !list) return;

  if (typeof TILAuth === 'undefined' || !TILAuth.isLoggedIn()) {
    bar.style.display = 'none';
    return;
  }

  const client = TILAuth.getClient();
  if (!client) return;

  try {
    const { data, error } = await client
      .from('saved_searches')
      .select('*')
      .eq('user_id', TILAuth.getUser().id)
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
      bar.style.display = 'none';
      return;
    }

    list.innerHTML = data.map(s => {
      const filtersJson = JSON.stringify(s.filters).replace(/"/g, '&quot;');
      return `
        <button class="saved-search-chip" onclick="applySavedSearch(${filtersJson})" title="${s.name}">
          ${s.name}
          <span class="saved-search-delete" onclick="event.stopPropagation(); deleteSavedSearch('${s.id}')">&times;</span>
        </button>
      `;
    }).join('');

    bar.style.display = 'flex';
  } catch (e) {
    console.error('[SavedSearch] Load error:', e);
  }
}

function applySavedSearch(filters) {
  if (!filters) return;
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || 'all'; };
  if (filters.search) {
    const searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = filters.search;
  }
  setVal('sector-filter', filters.sector);
  setVal('country-filter', filters.country);
  setVal('state-filter', filters.state);
  setVal('stage-filter', filters.stage);
  setVal('signal-filter', filters.signal);
  setVal('special-filter', filters.special);
  setVal('backed-filter', filters.backed);
  setVal('sort-filter', filters.sort);

  // Trigger filter application
  if (typeof applyFilters === 'function') applyFilters();
  else if (typeof renderCompanyGrid === 'function') renderCompanyGrid();
  showNotification('Search applied!');
}

async function deleteSavedSearch(id) {
  if (typeof TILAuth === 'undefined' || !TILAuth.isLoggedIn()) return;
  const client = TILAuth.getClient();
  if (!client) return;

  await client.from('saved_searches').delete().eq('id', id);
  loadSavedSearches();
  showNotification('Search deleted.');
}

// ─── ALERT PREFERENCES ───

async function saveAlertPreferences() {
  if (typeof TILAuth === 'undefined' || !TILAuth.isLoggedIn()) {
    if (typeof TILAuth !== 'undefined') TILAuth.showAuthModal();
    return;
  }

  const client = TILAuth.getClient();
  if (!client) return;

  const categories = [...document.querySelectorAll('#alert-prefs-categories input:checked')].map(i => i.value);
  const prefs = {
    user_id: TILAuth.getUser().id,
    categories: categories,
    priority_threshold: document.getElementById('alert-pref-threshold')?.value || 'all',
    email_enabled: document.getElementById('alert-pref-email-toggle')?.checked || false,
    email_frequency: document.getElementById('alert-pref-frequency')?.value || 'daily',
    updated_at: new Date().toISOString()
  };

  const { error } = await client
    .from('alert_preferences')
    .upsert(prefs, { onConflict: 'user_id' });

  if (error) {
    console.error('[AlertPrefs] Save error:', error);
    showNotification('Failed to save preferences.');
  } else {
    showNotification('Alert preferences saved!');
  }
}

async function loadAlertPreferences() {
  if (typeof TILAuth === 'undefined' || !TILAuth.isLoggedIn()) return;

  const client = TILAuth.getClient();
  if (!client) return;

  try {
    const { data, error } = await client
      .from('alert_preferences')
      .select('*')
      .eq('user_id', TILAuth.getUser().id)
      .single();

    if (error || !data) return;

    // Apply saved preferences to the UI
    if (data.categories && data.categories.length > 0) {
      document.querySelectorAll('#alert-prefs-categories input').forEach(input => {
        input.checked = data.categories.includes(input.value);
      });
    }

    const threshold = document.getElementById('alert-pref-threshold');
    if (threshold && data.priority_threshold) threshold.value = data.priority_threshold;

    const emailToggle = document.getElementById('alert-pref-email-toggle');
    if (emailToggle) emailToggle.checked = data.email_enabled || false;

    const frequency = document.getElementById('alert-pref-frequency');
    if (frequency && data.email_frequency) frequency.value = data.email_frequency;

    // Show preferences panel if user is logged in
    const prefsPanel = document.getElementById('alert-preferences-panel');
    if (prefsPanel) prefsPanel.style.display = 'block';
  } catch (e) {
    console.error('[AlertPrefs] Load error:', e);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// THESIS COLLISION DETECTOR
// ═══════════════════════════════════════════════════════════════════════════

function initThesisCollision() {
  const mapContainer = document.getElementById('thesis-collision-map');
  const detailPanel = document.getElementById('thesis-detail-panel');
  const searchInput = document.getElementById('thesis-search');
  const chipContainer = document.getElementById('thesis-filter-chips');

  if (!mapContainer || typeof COMPANIES === 'undefined') return;

  // Cluster color palette — grouped by domain
  const DOMAIN_COLORS = {
    'ai': '#6366f1',        // indigo
    'autonomy': '#ef4444',  // red
    'battery': '#22c55e',   // green
    'biotech': '#ec4899',   // pink
    'brain': '#a855f7',     // purple
    'carbon': '#14b8a6',    // teal
    'cement': '#78716c',    // stone
    'chiplet': '#f59e0b',   // amber
    'construction': '#78716c',
    'consumer': '#8b5cf6',  // violet
    'data': '#60a5fa',      // blue
    'defense': '#dc2626',   // red-dark
    'electrolysis': '#10b981',
    'energy': '#f97316',    // orange
    'evtol': '#06b6d4',     // cyan
    'fusion': '#f43f5e',    // rose
    'geothermal': '#d97706',
    'green': '#16a34a',
    'humanoid': '#7c3aed',  // violet-dark
    'inspection': '#64748b',
    'logistics': '#0ea5e9', // sky
    'manufacturing': '#b45309',
    'maritime': '#0891b2',  // cyan-dark
    'medical': '#db2777',
    'nuclear': '#eab308',   // yellow
    'quantum': '#8b5cf6',   // violet
    'robotics': '#7c3aed',
    'satellite': '#2563eb', // blue-dark
    'semiconductor': '#f59e0b',
    'space': '#60a5fa',
    'supersonic': '#ef4444',
    'synfuels': '#84cc16',  // lime
    'transport': '#06b6d4',
  };

  function getClusterColor(clusterId) {
    const domain = clusterId.split('-')[0];
    return DOMAIN_COLORS[domain] || '#FF6B2C';
  }

  // Build cluster data from COMPANIES
  const clusters = {};
  COMPANIES.forEach(company => {
    const cluster = company.thesisCluster;
    if (!cluster) return;
    if (!clusters[cluster]) {
      clusters[cluster] = {
        id: cluster,
        companies: [],
        totalRaised: 0,
      };
    }
    clusters[cluster].companies.push(company);

    // Parse funding
    const raised = company.totalRaised || '';
    const match = raised.match(/([\d.]+)\s*(B|M|K)/i);
    if (match) {
      let val = parseFloat(match[1]);
      if (match[2].toUpperCase() === 'B') val *= 1000;
      else if (match[2].toUpperCase() === 'K') val /= 1000;
      clusters[cluster].totalRaised += val;
    }
  });

  // Convert to sorted array
  const clusterArray = Object.values(clusters)
    .sort((a, b) => b.companies.length - a.companies.length);

  // Domain filter chips
  const domains = new Set();
  clusterArray.forEach(c => {
    const domain = c.id.split('-')[0];
    domains.add(domain);
  });

  const domainLabels = {
    'ai': 'AI & Software',
    'autonomy': 'Autonomy & Drones',
    'battery': 'Batteries',
    'biotech': 'Biotech',
    'brain': 'Brain-Computer',
    'carbon': 'Carbon Capture',
    'cement': 'Green Cement',
    'chiplet': 'Chip Packaging',
    'construction': 'Construction',
    'consumer': 'Consumer',
    'data': 'Data Centers',
    'defense': 'Defense',
    'electrolysis': 'Green Hydrogen',
    'energy': 'Energy Storage',
    'evtol': 'eVTOL',
    'fusion': 'Fusion',
    'geothermal': 'Geothermal',
    'green': 'Green Metals',
    'humanoid': 'Humanoid Robots',
    'inspection': 'Inspection',
    'logistics': 'Logistics',
    'manufacturing': 'Manufacturing',
    'maritime': 'Maritime',
    'medical': 'Medical',
    'nuclear': 'Nuclear',
    'quantum': 'Quantum',
    'robotics': 'Robotics',
    'satellite': 'Satellites',
    'semiconductor': 'Semiconductors',
    'space': 'Space',
    'supersonic': 'Supersonic',
    'synfuels': 'Synthetic Fuels',
    'transport': 'Transport',
  };

  let activeFilter = null;

  // Render filter chips
  if (chipContainer) {
    const sortedDomains = [...domains].sort();
    sortedDomains.forEach(domain => {
      const chip = document.createElement('button');
      chip.className = 'thesis-filter-chip';
      chip.textContent = domainLabels[domain] || domain;
      chip.dataset.domain = domain;
      chip.style.borderColor = DOMAIN_COLORS[domain] || '#333';
      chip.addEventListener('click', () => {
        if (activeFilter === domain) {
          activeFilter = null;
          chip.classList.remove('active');
        } else {
          activeFilter = domain;
          chipContainer.querySelectorAll('.thesis-filter-chip').forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
        }
        filterClusters();
      });
      chipContainer.appendChild(chip);
    });
  }

  // Format cluster label from ID
  function formatLabel(id) {
    return id.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  // Render cluster cards
  function renderClusters(filtered) {
    mapContainer.innerHTML = '';
    (filtered || clusterArray).forEach(cluster => {
      const color = getClusterColor(cluster.id);
      const card = document.createElement('div');
      card.className = 'thesis-cluster-card';
      card.style.setProperty('--cluster-color', color);
      card.dataset.clusterId = cluster.id;

      const fundingStr = cluster.totalRaised >= 1000
        ? `$${(cluster.totalRaised / 1000).toFixed(0)}B+`
        : `$${cluster.totalRaised.toFixed(0)}M`;

      const previewNames = cluster.companies.slice(0, 4).map(c => c.name).join(', ');
      const more = cluster.companies.length > 4 ? ` +${cluster.companies.length - 4} more` : '';

      card.innerHTML = `
        <div class="thesis-cluster-count">${cluster.companies.length}</div>
        <div class="thesis-cluster-count-label">companies</div>
        <div class="thesis-cluster-name">${formatLabel(cluster.id)}</div>
        <div class="thesis-cluster-companies-preview">${previewNames}${more}</div>
      `;

      card.addEventListener('click', () => showClusterDetail(cluster));
      mapContainer.appendChild(card);
    });
  }

  // Show cluster detail panel
  function showClusterDetail(cluster) {
    const titleEl = document.getElementById('thesis-detail-title');
    const countEl = document.getElementById('thesis-detail-count');
    const companiesEl = document.getElementById('thesis-detail-companies');

    if (!titleEl || !countEl || !companiesEl || !detailPanel) return;

    titleEl.textContent = formatLabel(cluster.id);
    countEl.textContent = `${cluster.companies.length} companies`;

    // Sort by signal strength
    const signalOrder = { 'hot': 0, 'rising': 1, 'established': 2, 'early': 3, 'stealth': 4 };
    const sorted = [...cluster.companies].sort((a, b) =>
      (signalOrder[a.signal] || 5) - (signalOrder[b.signal] || 5)
    );

    companiesEl.innerHTML = sorted.map(company => {
      const stage = escapeHtml(company.fundingStage || company.stage || '');
      const raised = escapeHtml(company.totalRaised || '');
      const location = escapeHtml(company.location || '');
      const approach = escapeHtml(company.techApproach || company.description || '');
      const signalEmoji = { hot: '🔥', rising: '📈', established: '💚', early: '🌱', stealth: '👻' };
      const emoji = signalEmoji[company.signal] || '';
      const safeName = escapeHtml(company.name || '');
      const hrefUrl  = 'company.html?c=' + encodeURIComponent(company.name || '');

      return `
        <div class="thesis-company-card" onclick="window.location.href='${escapeAttr(hrefUrl)}'">
          <div class="thesis-company-name">${emoji} ${safeName}</div>
          <div class="thesis-company-meta">${stage} ${raised ? '| ' + raised : ''} ${location ? '| ' + location : ''}</div>
          <div class="thesis-company-approach">${approach}</div>
        </div>
      `;
    }).join('');

    detailPanel.style.display = 'block';
    detailPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    // Highlight the selected card
    mapContainer.querySelectorAll('.thesis-cluster-card').forEach(card => {
      card.style.opacity = card.dataset.clusterId === cluster.id ? '1' : '0.4';
    });
  }

  // Close detail panel
  const closeBtn = document.getElementById('thesis-detail-close');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      detailPanel.style.display = 'none';
      mapContainer.querySelectorAll('.thesis-cluster-card').forEach(card => {
        card.style.opacity = '1';
      });
    });
  }

  // Filter clusters by search and domain
  function filterClusters() {
    const searchTerm = (searchInput ? searchInput.value : '').toLowerCase();
    const cards = mapContainer.querySelectorAll('.thesis-cluster-card');

    cards.forEach(card => {
      const id = card.dataset.clusterId;
      const domain = id.split('-')[0];
      const label = formatLabel(id).toLowerCase();
      const cluster = clusters[id];
      const companyNames = cluster ? cluster.companies.map(c => c.name.toLowerCase()).join(' ') : '';

      const matchesSearch = !searchTerm || label.includes(searchTerm) || id.includes(searchTerm) || companyNames.includes(searchTerm);
      const matchesDomain = !activeFilter || domain === activeFilter;

      card.classList.toggle('hidden', !(matchesSearch && matchesDomain));
    });
  }

  // Search input
  if (searchInput) {
    searchInput.addEventListener('input', filterClusters);
  }

  // Initial render
  renderClusters();
}

// ═══════════════════════════════════════════════════════════════════════
// OPTI — AI ASSISTANT CHAT ENGINE
// ═══════════════════════════════════════════════════════════════════════

function initOpti() {
  const panel = document.getElementById('opti-panel');
  const fab = document.getElementById('opti-fab');
  const input = document.getElementById('opti-input');
  const sendBtn = document.getElementById('opti-send');
  const messagesEl = document.getElementById('opti-messages');
  const suggestionsEl = document.getElementById('opti-suggestions');

  if (!panel || !fab || !input || !sendBtn || !messagesEl) return;

  let isOpen = false;
  let conversationHistory = [];

  // ── Opti Phase 2: RAG API Configuration ──
  const OPTI_API_URL = 'https://imxrdesbozbxmlffewyr.supabase.co/functions/v1/opti-chat';
  const OPTI_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlteHJkZXNib3pieG1sZmZld3lyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE0NTM2MDQsImV4cCI6MjA4NzAyOTYwNH0.ULUcvwaU2d-gyL_k6lcRziIEsndnDLGtMkV61Q9Knq0';
  const OPTI_USE_RAG = true;  // Set to false to disable RAG and use local-only mode

  // ── Toggle Panel ──
  function togglePanel() {
    isOpen = !isOpen;
    panel.classList.toggle('open', isOpen);
    fab.classList.toggle('open', isOpen);
    if (isOpen) {
      setTimeout(() => input.focus(), 300);
      // Remove badge on first open
      const badge = fab.querySelector('.opti-fab-badge');
      if (badge) badge.remove();
    }
  }
  fab.addEventListener('click', togglePanel);

  // ── Close on Escape ──
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) togglePanel();
  });

  // ── Send Message (async — RAG with local fallback) ──
  async function sendMessage(text) {
    if (!text || !text.trim()) return;
    text = text.trim();

    // Add user message
    addMessage(text, 'user');
    conversationHistory.push({ role: 'user', content: text });
    input.value = '';
    sendBtn.disabled = true;

    // Hide suggestions after first message
    if (suggestionsEl) suggestionsEl.style.display = 'none';

    // Show typing indicator
    const typing = showTyping();

    // ── Try RAG API first, fall back to local ──
    if (OPTI_USE_RAG) {
      try {
        const response = await fetchOptiResponse(text);
        typing.remove();

        if (response.fallback) {
          // API returned fallback signal — use local response
          const localResponse = generateResponse(text);
          addMessage(localResponse.text, 'bot', localResponse.meta);
          conversationHistory.push({ role: 'bot', content: localResponse.text });
        } else {
          // Render RAG response (convert markdown bold to HTML)
          let html = response.text
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n- /g, '<br>\u2022 ')
            .replace(/\n\d+\.\s/g, function(match) { return '<br>' + match.trim() + ' '; })
            .replace(/\n/g, '<br>');

          // Build source attribution
          const meta = {};
          if (response.sources && response.sources.length > 0) {
            const sourceTypes = [...new Set(response.sources.map(s => s.type))];
            const labels = sourceTypes.map(t =>
              t === 'podcast' ? 'Podcast transcript'
              : t === 'research' ? 'Research report'
              : t === 'optimism' ? 'Optimism research'
              : 'Research notes'
            );
            meta.source = labels.join(' + ');
          }

          addMessage(html, 'bot', meta);
          conversationHistory.push({ role: 'bot', content: response.text });
        }
      } catch (err) {
        console.warn('[Opti] RAG API error, falling back to local:', err);
        typing.remove();
        const localResponse = generateResponse(text);
        addMessage(localResponse.text, 'bot', localResponse.meta);
        conversationHistory.push({ role: 'bot', content: localResponse.text });
      }
    } else {
      // Local-only mode
      setTimeout(() => {
        typing.remove();
        const response = generateResponse(text);
        addMessage(response.text, 'bot', response.meta);
        conversationHistory.push({ role: 'bot', content: response.text });
      }, 600 + Math.random() * 800);
    }
  }

  // ── RAG API Fetch ──
  async function fetchOptiResponse(text) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout

    try {
      const res = await fetch(OPTI_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': OPTI_ANON_KEY,
        },
        body: JSON.stringify({
          message: text,
          conversationHistory: conversationHistory.slice(-20),
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error('API returned ' + res.status);
      }

      return await res.json();
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        console.warn('[Opti] Request timed out after 15s');
      }
      throw err;
    }
  }

  // ── Add Message to DOM ──
  function addMessage(text, role, meta) {
    const msg = document.createElement('div');
    msg.className = 'opti-msg ' + role;

    let html = text;

    // Add company pill if meta has one
    if (meta && meta.company) {
      const slug = companyToSlug(meta.company);
      html += '<br><span class="opti-msg-company" onclick="window.location.hash=\'company/' + slug + '\'">' + meta.company + ' \u2192</span>';
    }
    // Add source attribution + RAG badge
    if (meta && meta.source) {
      html += '<span class="opti-msg-source">\u2014 ' + meta.source + ' <span class="opti-rag-badge">AI-enhanced</span></span>';
    }

    msg.innerHTML = html;
    messagesEl.appendChild(msg);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  // ── Typing Indicator ──
  function showTyping() {
    const el = document.createElement('div');
    el.className = 'opti-typing';
    el.innerHTML = '<div class="opti-typing-dot"></div><div class="opti-typing-dot"></div><div class="opti-typing-dot"></div>';
    messagesEl.appendChild(el);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return el;
  }

  // ── Suggestion Chips ──
  if (suggestionsEl) {
    suggestionsEl.addEventListener('click', (e) => {
      if (e.target.classList.contains('opti-suggestion')) {
        sendMessage(e.target.textContent);
      }
    });
  }

  // ── Input handlers ──
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input.value);
    }
  });
  input.addEventListener('input', () => {
    sendBtn.disabled = !input.value.trim();
  });
  sendBtn.addEventListener('click', () => sendMessage(input.value));

  // ── Company Lookup Helper ──
  function findCompany(query) {
    if (typeof COMPANIES === 'undefined') return null;
    const q = query.toLowerCase();
    return COMPANIES.find(c =>
      c.name.toLowerCase() === q ||
      c.name.toLowerCase().includes(q)
    );
  }

  // ── Sector Lookup ──
  function findSector(query) {
    if (typeof SECTORS === 'undefined') return null;
    const q = query.toLowerCase();
    for (const [key, val] of Object.entries(SECTORS)) {
      if (key.toLowerCase().includes(q) || (val.label && val.label.toLowerCase().includes(q))) {
        return { key: key, data: val };
      }
    }
    return null;
  }

  // ── Get composite score from nested scores object ──
  function compositeScore(c) {
    if (!c.scores) return 0;
    const s = c.scores;
    return (s.team || 0) + (s.traction || 0) + (s.techMoat || 0) + (s.market || 0) + (s.momentum || 0);
  }

  // ── Get top companies by composite score ──
  function getTopCompanies(n) {
    if (typeof COMPANIES === 'undefined') return [];
    return [...COMPANIES]
      .filter(c => c.scores)
      .sort((a, b) => compositeScore(b) - compositeScore(a))
      .slice(0, n);
  }

  // ── Smart Response Generator ──
  function generateResponse(query) {
    const q = query.toLowerCase();
    const words = q.split(/\s+/);

    // ─── Greetings ───
    if (/^(hi|hey|hello|sup|yo|what'?s up)/i.test(q)) {
      return {
        text: "Hey! \ud83d\udc4b I'm <strong>Opti</strong>, your frontier tech intelligence sidekick. I know everything in the ROS Innovators League database \u2014 " +
              (typeof COMPANIES !== 'undefined' ? COMPANIES.length : '500+') +
              " companies across defense, space, energy, biotech, and robotics. Ask me anything! What are you curious about?"
      };
    }

    // ─── Company-Specific Queries ───
    // Try to extract a company name from the query
    let company = null;
    if (typeof COMPANIES !== 'undefined') {
      // Try exact and partial matches
      for (const c of COMPANIES) {
        const name = c.name.toLowerCase();
        if (q.includes(name) || name.split(/\s+/).every(w => q.includes(w))) {
          company = c;
          break;
        }
      }
      // Fallback: try each word
      if (!company) {
        for (const w of words) {
          if (w.length < 3) continue;
          const match = findCompany(w);
          if (match) { company = match; break; }
        }
      }
    }

    if (company) {
      return buildCompanyResponse(company, q);
    }

    // ─── Sector Questions ───
    const sectorKeywords = ['defense', 'space', 'energy', 'biotech', 'robotics', 'ai', 'quantum', 'nuclear',
                             'autonomous', 'drone', 'cyber', 'manufacturing', 'materials', 'fusion', 'satellite'];
    const matchedSector = sectorKeywords.find(s => q.includes(s));
    if (matchedSector || /sector|industry|categor|space/i.test(q)) {
      return buildSectorResponse(matchedSector || q, q);
    }

    // ─── "Top" / "Best" Queries ───
    if (/top|best|biggest|highest|leading|most promising/i.test(q)) {
      return buildTopResponse(q);
    }

    // ─── Valuation Queries ───
    if (/valuation|worth|valued|market cap|how much/i.test(q)) {
      return buildValuationResponse(q);
    }

    // ─── Funding / Investors ───
    if (/fund|rais|invest|capital|series|round/i.test(q)) {
      return buildFundingResponse(q);
    }

    // ─── Location Queries ───
    if (/where|location|based|headquarter|city|country/i.test(q)) {
      return buildLocationResponse(q);
    }

    // ─── Mafia / Network Queries ───
    if (/mafia|alumni|network|founder.*from|ex-|former/i.test(q)) {
      return buildMafiaResponse(q);
    }

    // ─── "How many" / Stats ───
    if (/how many|count|total|number of/i.test(q)) {
      return buildStatsResponse(q);
    }

    // ─── What is / Explain ───
    if (/what is|what are|explain|tell me about|describe/i.test(q)) {
      // Last resort: try to find a company from longer words
      for (const w of words) {
        if (w.length >= 4) {
          const match = findCompany(w);
          if (match) return buildCompanyResponse(match, q);
        }
      }
      return buildGeneralResponse(q);
    }

    // ─── Fallback ───
    return buildGeneralResponse(q);
  }

  // ── Response Builders ──

  function buildCompanyResponse(c, q) {
    const parts = [];
    const name = '<strong>' + c.name + '</strong>';

    // Determine what aspect the user is asking about
    if (/fund|rais|capital|series|round|money/i.test(q)) {
      parts.push(name + ' has raised <strong>' + (c.totalRaised || 'undisclosed funding') + '</strong>.');
      if (c.fundingStage) parts.push('Current stage: ' + c.fundingStage + '.');
      if (c.signal) parts.push('Signal: ' + c.signal + '.');
    } else if (/valuat|worth|valued/i.test(q)) {
      parts.push(name + (c.valuation ? ' is valued at <strong>' + c.valuation + '</strong>.' : ' has no public valuation yet.'));
      if (c.totalRaised) parts.push("They've raised " + c.totalRaised + ' total.');
    } else if (/who|founder|ceo|team|lead/i.test(q)) {
      parts.push(name + ' was founded by <strong>' + (c.founder || 'undisclosed founders') + '</strong>.');
      if (c.sector) parts.push('They operate in ' + c.sector + '.');
    } else if (/where|locat|based|hq/i.test(q)) {
      parts.push(name + ' is based in <strong>' + (c.location || 'an undisclosed location') + '</strong>.');
    } else if (/compet|rival|vs|versus|alternative/i.test(q)) {
      parts.push(name + ' operates in the ' + (c.sector || 'frontier tech') + ' space.');
      if (c.competitors && c.competitors.length) {
        parts.push('Direct competitors: ' + c.competitors.join(', ') + '.');
      } else {
        const sameSector = typeof COMPANIES !== 'undefined'
          ? COMPANIES.filter(x => x.sector === c.sector && x.name !== c.name).slice(0, 4)
          : [];
        if (sameSector.length) {
          parts.push('Peers in the same sector: ' + sameSector.map(x => x.name).join(', ') + '.');
        }
      }
    } else if (/thesis|bull|bear|risk/i.test(q)) {
      if (c.thesis) {
        if (c.thesis.bull) parts.push('<strong>Bull case:</strong> ' + c.thesis.bull);
        if (c.thesis.bear) parts.push('<strong>Bear case:</strong> ' + c.thesis.bear);
      } else {
        parts.push(name + " \u2014 I don't have a detailed thesis for this company yet.");
      }
    } else {
      // General overview — truncate long descriptions
      const desc = c.description || 'a frontier tech company';
      const shortDesc = desc.length > 200 ? desc.substring(0, 200) + '...' : desc;
      parts.push(name + ' \u2014 ' + shortDesc);
      if (c.sector) parts.push('Sector: ' + c.sector + '.');
      if (c.location) parts.push('Based in ' + c.location + '.');
      if (c.valuation) parts.push('Valuation: ' + c.valuation + '.');
      if (c.totalRaised) parts.push('Total raised: ' + c.totalRaised + '.');
      if (c.founder) parts.push('Founder(s): ' + c.founder + '.');
    }

    return { text: parts.join(' '), meta: { company: c.name } };
  }

  function buildSectorResponse(sector, q) {
    if (typeof COMPANIES === 'undefined') {
      return { text: "I'd love to break that down, but the company database hasn't loaded yet. Try refreshing the page!" };
    }
    const matching = COMPANIES.filter(c => {
      const s = (c.sector || '').toLowerCase();
      const d = (c.description || '').toLowerCase();
      return s.includes(sector) || d.includes(sector);
    });
    if (matching.length === 0) {
      return { text: "I don't have a specific \"" + sector + "\" sector bucket, but many of our " + COMPANIES.length + " companies touch on that theme. Try asking about a specific company!" };
    }
    const top = matching.sort((a, b) => compositeScore(b) - compositeScore(a)).slice(0, 5);
    return {
      text: "We track <strong>" + matching.length + " companies</strong> in the " + sector + " space. Here are the top scorers:<br><br>" +
            top.map((c, i) => (i + 1) + ". <strong>" + c.name + "</strong> \u2014 " + (c.sector || '') + (compositeScore(c) ? ' (score: ' + compositeScore(c) + '/50)' : '')).join('<br>') +
            "<br><br>Want me to go deeper on any of these?"
    };
  }

  function buildTopResponse(q) {
    const top = getTopCompanies(5);
    if (!top.length) {
      return { text: "The database is still loading. Give it a second and try again!" };
    }
    return {
      text: "Here are the top-rated companies in the ROS Innovators League right now:<br><br>" +
            top.map((c, i) => '<strong>' + (i + 1) + '. ' + c.name + '</strong> \u2014 ' + (c.sector || '') + ' (score: ' + compositeScore(c) + '/50)').join('<br>') +
            "<br><br>These scores factor in team strength, traction, tech moat, market size, and momentum. Anything catch your eye?"
    };
  }

  function buildValuationResponse(q) {
    if (typeof COMPANIES === 'undefined') return { text: "Database loading..." };
    const valued = COMPANIES.filter(c => c.valuation).sort((a, b) => {
      const av = parseValuation(a.valuation);
      const bv = parseValuation(b.valuation);
      return bv - av;
    }).slice(0, 5);
    if (!valued.length) return { text: "I don't have valuation data loaded right now. Check the Valuations page for the full breakdown!" };
    return {
      text: "Here are the highest-valued companies we track:<br><br>" +
            valued.map((c, i) => '<strong>' + (i + 1) + '. ' + c.name + '</strong> \u2014 ' + c.valuation).join('<br>') +
            "<br><br>Keep in mind: private company valuations are estimates based on last-round pricing. Head to the <a href='valuations.html' style='color:#FF6B2C'>Valuations page</a> for the full picture."
    };
  }

  function buildFundingResponse(q) {
    if (typeof COMPANIES === 'undefined') return { text: "Database loading..." };
    const funded = COMPANIES.filter(c => c.totalRaised).sort((a, b) => {
      const av = parseValuation(a.totalRaised);
      const bv = parseValuation(b.totalRaised);
      return bv - av;
    }).slice(0, 5);
    return {
      text: "The most well-funded companies in our database:<br><br>" +
            funded.map((c, i) => '<strong>' + (i + 1) + '. ' + c.name + '</strong> \u2014 ' + c.totalRaised + (c.lastRound ? ' (last: ' + c.lastRound + ')' : '')).join('<br>') +
            "<br><br>Want to know who's investing in any of these?"
    };
  }

  function buildLocationResponse(q) {
    if (typeof COMPANIES === 'undefined') return { text: "Database loading..." };
    // Aggregate by full location string (so "Cambridge, MA" and
    // "Cambridge, UK" stay distinct in the response).
    const cities = {};
    COMPANIES.forEach(c => {
      if (c.location) {
        const cityKey = c.location.trim();
        cities[cityKey] = (cities[cityKey] || 0) + 1;
      }
    });
    const topCities = Object.entries(cities).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return {
      text: "Our companies span the globe, but here's where the frontier tech density is highest:<br><br>" +
            topCities.map(([city, count]) => '<strong>' + city + '</strong> \u2014 ' + count + ' companies').join('<br>') +
            "<br><br>Interested in companies from a specific city or region?"
    };
  }

  function buildMafiaResponse(q) {
    if (typeof FOUNDER_MAFIAS === 'undefined') {
      return { text: "I track founder networks and mafia connections! But the data module hasn't loaded yet. Try the Founder Mafia Explorer section on the homepage." };
    }
    // Round 7m: use merged curated + auto mafia clusters for richer answers
    const mergedSource = (typeof getMergedMafias === 'function') ? getMergedMafias() : FOUNDER_MAFIAS;
    const mafiaEntries = Object.entries(mergedSource).slice(0, 5);
    const totalMafias = Object.keys(mergedSource).length;
    return {
      text: "The ROS Innovators League tracks <strong>" + totalMafias + " founder mafias</strong> \u2014 alumni networks from elite companies that spawn new startups:<br><br>" +
            mafiaEntries.map(([name, m]) => '\u2022 <strong>' + name + '</strong> \u2014 ' + m.companies.length + ' companies (' + m.companies.slice(0, 3).map(c => c.company).join(', ') + (m.companies.length > 3 ? '...' : '') + ')').join('<br>') +
            "<br><br>The SpaceX and Palantir mafias are especially prolific. Want me to dig into any of these?"
    };
  }

  function buildStatsResponse(q) {
    if (typeof COMPANIES === 'undefined') return { text: "Database loading..." };
    const sectors = {};
    const countries = new Set();
    COMPANIES.forEach(c => {
      if (c.sector) sectors[c.sector] = (sectors[c.sector] || 0) + 1;
      const country = getCountry(c.state, c.location);
      if (country) countries.add(country);
    });
    return {
      text: "By the numbers:<br><br>" +
            "\u2022 <strong>" + COMPANIES.length + "</strong> companies tracked<br>" +
            "\u2022 <strong>" + Object.keys(sectors).length + "</strong> sectors<br>" +
            "\u2022 <strong>" + countries.size + "</strong> countries<br>" +
            "\u2022 Top sectors: " + Object.entries(sectors).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s, n]) => s + ' (' + n + ')').join(', ') +
            "<br><br>This is probably the most comprehensive frontier tech database you'll find outside of PitchBook. What do you want to explore?"
    };
  }

  function buildGeneralResponse(q) {
    const responses = [
      "Interesting question! I'm currently trained on the " + (typeof COMPANIES !== 'undefined' ? COMPANIES.length : '500+') +
        " companies in the ROS Innovators League database. Try asking me about a specific company, sector, or trend \u2014 like \"Tell me about Anduril\" or \"What are the top defense startups?\"",
      "I'm Opti \u2014 I know frontier tech inside and out. Try asking me:<br>" +
        "\u2022 About a company: \"What's SpaceX's valuation?\"<br>" +
        "\u2022 About a sector: \"Top biotech companies\"<br>" +
        "\u2022 About trends: \"Where are most companies based?\"<br>" +
        "\u2022 About networks: \"Tell me about the SpaceX mafia\"",
      "Hmm, I'm not sure I caught that one. I'm best at answering questions about the " + (typeof COMPANIES !== 'undefined' ? COMPANIES.length : '500+') +
        " frontier tech companies we track. Try asking about a specific company, sector, or \"show me the top 5\" \u2014 I'll light up. \ud83d\ude80"
    ];
    return { text: responses[Math.floor(Math.random() * responses.length)] };
  }

  // ── Welcome message on first load ──
  addMessage(
    "Hey! I'm <strong>Opti</strong> \ud83d\ude80 \u2014 your rational optimist co-pilot for frontier tech. I've got " +
    (typeof COMPANIES !== 'undefined' ? '<strong>' + COMPANIES.length + ' companies</strong>' : '500+ companies') +
    " in my brain across defense, space, energy, biotech, and robotics." +
    (OPTI_USE_RAG ? " <em>Plus</em>, I can draw from podcast interviews, research reports, and proprietary ROS analysis." : "") +
    "<br><br>Ask me anything \u2014 company deep dives, sector breakdowns, investment theses, or what our podcast guests are saying.",
    'bot'
  );
}
