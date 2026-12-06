# Doomscroll to Profit × Jammie AI

> **"What if doomscrolling made your brand money? Keep scrolling. It gets profitable. Ready to ship."**

A multiplayer viral growth game built for **brand founders and marketers** to experience **Jammie AI** (*it does the boring bits of marketing, so your brand can bring the madness*) and join the waitlist.

## Key Features

1. **Upgraded 7-Character Marketing Squad (`characters.js`)**:
   - **Creator (Founder)** & **Rival Founder** avatars
   - **Jammie AI** (crowned strawberry mascot that drops in for 2.5×–5× Profit Override)
   - **5 Distinct Marketing Task Characters**: `CONTENT` (Hook Surge magnet), `ENGAGEMENT` (Focus Shield), `FOLLOWERS` (Pickup Magnet), `CAMPAIGNS` (Trap-Clearing Ad Blast), and `CUSTOMERS` (High-Ticket Checkout MRR)
2. **3 Multiplayer Modes (`multiplayer.js` + `viralCodec.js`)**:
   - **Viral Ghost Duel (`?duel=`)**: Stateless Base64 URLs embed your exact live movement Ghost + deterministic feed seed + multi-hop Squad Leaderboard (`Hop #1 → #2 → #3...`).
   - **Live 2P Room (`?room=CODE`)**: Real-time WebRTC P2P (PeerJS) + instant `BroadcastChannel` local tab sync.
   - **2P Same-Screen Desk Duel**: `WASD + Shift` vs `Arrow Keys + Enter`.
3. **End-of-Game 9:16 Instagram Story Studio (`storyCard.js`)**:
   - Generates a crisp **`1080×1920` Instagram Story PNG** featuring your Brand Name, MRR yield, Multiplayer Duel verdict, all 7 squad characters, the Jammie tagline, and a dedicated Link Sticker drop zone — with 1-click Web Share handoff + PNG download + caption copy.
4. **Interactive "Ready to Ship" Preview & Referral Waitlist (`config.js` + `app.js`)**.

## Run & Test Locally

```bash
# Run unit tests
node --test tests/game.test.mjs

# Serve locally
python3 -m http.server 8090
```
# new_jammie
