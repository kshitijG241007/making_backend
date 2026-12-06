/**
 * Jammie.ai Brand, Tagline & Referral Configuration
 * ------------------------------------------------
 * Hardcoded referral attribution lives inside the app while
 * shared links carry stateless Base64 multiplayer ghost duels & squad leaderboards.
 */
export const JAMMIE_CONFIG = {
  appName: 'Doomscroll to Profit',
  brandName: 'Jammie AI',
  domain: 'jammie.ai',
  tagline: 'What if doomscrolling made your brand money? Keep scrolling. It gets profitable. Ready to ship.',
  shortTagline: 'Keep scrolling. It gets profitable. Ready to ship.',
  headlineRecommendation: 'It does the boring bits of marketing, so your brand can bring the madness.',
  officialUrl: 'https://jammie.ai/',
  demoUrl: 'https://demo.jammie.ai/',
  designUrl: 'https://design.jammie.ai/',
  privacyUrl: 'https://jammie.ai/privacy',
  contactEmail: 'toast@jammie.ai',
  referralCode: 'JAMMIE-VIRAL-01',
  waitlistBaseUrl: '',
  publicGameUrl: 'https://dhru2008.github.io/Axiom/',
  whatsappShareTarget: 5,
  ctaButtonText: "Join Jammie's Waitlist",
  roundDurationSec: 30,
  jammieDropTimeSec: 15
};

/**
 * Returns the live game URL to print on the Instagram Story banner & share cards.
 */
export function getShareableGameUrl() {
  if (typeof window !== 'undefined' && window.location) {
    const { hostname, origin, pathname } = window.location;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${origin}${pathname}`;
    }
  }
  return JAMMIE_CONFIG.publicGameUrl;
}

/**
 * Builds the Jammie waitlist URL with hardcoded referral code & viral hop context.
 * @param {number} hop
 * @param {string} [brandName]
 * @returns {string}
 */
export function getJammieWaitlistUrl(hop = 1, brandName = '') {
  if (!JAMMIE_CONFIG.waitlistBaseUrl || JAMMIE_CONFIG.waitlistBaseUrl === '#') {
    return '#jammie-waitlist';
  }
  const url = new URL(JAMMIE_CONFIG.waitlistBaseUrl);
  url.searchParams.set('ref', JAMMIE_CONFIG.referralCode);
  url.searchParams.set('src', 'doomscroll_profit');
  url.searchParams.set('hop', String(hop));
  if (brandName) url.searchParams.set('brand', brandName.slice(0, 40));
  return url.toString();
}
