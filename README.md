# APEX TOWER — Skyscraper Empire Tycoon

An interactive cutaway skyscraper tycoon game built with zero dependencies (HTML5 Canvas, ES Modules, Web Audio API, and CSS).

**Play Live:** https://co1lz.github.io/apex-tower-tycoon/

## Features
- **Live Cutaway Skyscraper Canvas**: Watch glass elevators transport tenants across 12 uniquely illustrated floor types—from Artisan Coffee Bars and Bioluminescent Sky Gardens to Quantum Server Vaults and an Orbital Skydeck & Helipad.
- **Adjacency Synergies**: Place complementary floors next to each other to ignite pulsing green synergy links (`+20%` to `+35%` revenue boosts).
- **Elevator Traffic & Efficiency**: Keep lift capacity ahead of tenant demand with extra shafts, high-speed cables, and AI dispatch to unlock up to a `1.25×+` efficiency bonus.
- **Dynamic Day/Night Cycle & Rush Hours**: Morning, Day Peak, Evening Rush, and Night Life phases shift the skyline lighting and boost matching businesses.
- **VIP Arrivals & Executive Events**: Click arriving VIP Helicopters and Golden Limos for instant jackpots, and make executive decisions during timed events.
- **Star Ratings, Achievements & Prestige Cities**: Climb from ★1 to ★5, unlock 15 permanent-bonus achievements, and prestige with Blueprints into **Solstice Bay**, **Neo-Kyoto**, **Alpine Spire**, and **Ares Dome**.
- **Offline Earnings & Local Save**: Automatic `localStorage` saving with offline income calculation plus JSON export/import.

## Synergy Cheat Sheet
| Floor | Synergy |
| --- | --- |
| ☕ Coffee Bar + 💻 Indie Studio / 📈 FinTech | `+25%` to both adjacent floors |
| 🛍️ Boutique Retail | `+30%` on Floors 1–3, `+25%` with Bistro / Holo-Arcade |
| 🌿 Sky Garden | `+20%` Eco Boost to ALL floors directly above & below |
| 🧊 Quantum Vault | `+35%` to adjacent FinTech & Indie Studio |
| 🏊 Sky Spa + 🥂 Penthouse | `+25%` luxury synergy |
| 🏛️ Executive Boardroom | `+8%` global boost to ALL Commercial & Tech floors |
| 🚁 Orbital Skydeck (max 1) | `+25%` to top 3 floors & frequent VIP Helicopters |

## Controls
- **Click Floor**: Inspect breakdown, upgrade, demolish, or collect click bonus
- **Click `+ BUILD FLOOR #N`**: Build the currently selected floor type
- **Drag / Scroll**: Pan and zoom the tower camera
- **Keys**: `1`–`3` switch tabs · `T` top · `F` fit · `L` lobby · `B` build selected · `M` mute

## Local Development
Serve the directory with any static HTTP server (e.g., `npx serve .` or `python -m http.server 8080`) and open `http://localhost:8080`.
