/**
 * Persistent Waitlist & Referral Integrity Store
 * ----------------------------------------------
 * Implements server-side deduplication, referral code generation,
 * self-referral/same-device anti-cheat guards, and atomic JSON persistence.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

export function sanitizeRefCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
}

export function generateReferralCode(name, email, salt = '') {
  const prefix =
    String(name || 'JAM')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 5) || 'CREATOR';
  const seed = `${String(email || '').toLowerCase()}:${salt}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const num = String((hash % 900) + 100);
  return `${prefix}${num}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export class WaitlistStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { emails: {}, referrers: {} };
    this.loaded = false;
  }

  async load() {
    if (this.loaded) return;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      this.data = {
        emails: parsed.emails || {},
        referrers: parsed.referrers || {}
      };
    } catch {
      this.data = { emails: {}, referrers: {} };
    }
    this.loaded = true;
  }

  async persist() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    await fs.rename(tmpPath, this.filePath);
  }

  async register({ name, email, referredBy, deviceId, completedChallenge, soloScore }) {
    await this.load();

    const cleanName = String(name || '').trim().slice(0, 40);
    const normalizedEmail = String(email || '').trim().toLowerCase().slice(0, 120);
    const cleanDevice = String(deviceId || '').trim().slice(0, 32);
    const incomingRef = referredBy ? sanitizeRefCode(referredBy) : null;

    if (cleanName.length < 2) {
      return { ok: false, status: 400, error: 'Please enter your name (at least 2 characters).' };
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      return { ok: false, status: 400, error: 'Please enter a valid email address.' };
    }

    const existing = this.data.emails[normalizedEmail];
    if (existing) {
      const refBucket = this.data.referrers[existing.referralCode] || { referredEmails: [] };
      return {
        ok: true,
        status: 200,
        record: {
          name: existing.name,
          email: normalizedEmail,
          referralCode: existing.referralCode,
          referredBy: existing.referredBy || null,
          verifiedCount: refBucket.referredEmails.length,
          duplicateEmail: true
        }
      };
    }

    let myCode = generateReferralCode(cleanName, normalizedEmail, String(Date.now()));
    let attempt = 0;
    while (this.data.referrers[myCode]) {
      attempt += 1;
      myCode = generateReferralCode(cleanName, normalizedEmail, `${Date.now()}-${attempt}`);
    }

    // Integrity guard: block self-referral, same-device, and incomplete runs
    let attributedTo = null;
    if (incomingRef && incomingRef !== myCode && Boolean(completedChallenge)) {
      const refOwner = this.data.referrers[incomingRef];
      const isSameDevice = refOwner && cleanDevice && refOwner.ownerDeviceId === cleanDevice;
      const isSameEmail = refOwner && refOwner.ownerEmail === normalizedEmail;
      if (!isSameDevice && !isSameEmail) {
        attributedTo = incomingRef;
        if (!this.data.referrers[incomingRef]) {
          this.data.referrers[incomingRef] = {
            ownerEmail: null,
            ownerDeviceId: null,
            referredEmails: []
          };
        }
        if (!this.data.referrers[incomingRef].referredEmails.includes(normalizedEmail)) {
          this.data.referrers[incomingRef].referredEmails.push(normalizedEmail);
        }
      }
    }

    this.data.emails[normalizedEmail] = {
      name: cleanName,
      email: normalizedEmail,
      referralCode: myCode,
      referredBy: attributedTo,
      deviceId: cleanDevice || null,
      completedChallenge: Boolean(completedChallenge),
      soloScore: Number(soloScore || 0),
      createdAt: new Date().toISOString()
    };

    this.data.referrers[myCode] = {
      ownerEmail: normalizedEmail,
      ownerDeviceId: cleanDevice || null,
      referredEmails: []
    };

    await this.persist();

    return {
      ok: true,
      status: 201,
      record: {
        name: cleanName,
        email: normalizedEmail,
        referralCode: myCode,
        referredBy: attributedTo,
        verifiedCount: 0,
        duplicateEmail: false
      }
    };
  }

  async getStats(code = null) {
    await this.load();
    const totalSignups = Object.keys(this.data.emails).length;
    const cleanCode = code ? sanitizeRefCode(code) : null;
    const refBucket = cleanCode ? this.data.referrers[cleanCode] : null;
    return {
      totalSignups,
      code: cleanCode,
      verifiedCount: refBucket ? refBucket.referredEmails.length : 0
    };
  }
}
