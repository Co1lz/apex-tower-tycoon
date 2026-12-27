# APEX TOWER v1.1 — Skyscraper Empire Tycoon

An interactive cutaway skyscraper tycoon game built with zero dependencies (HTML5 Canvas, ES Modules, Web Audio API, and CSS).

**Play Live:** https://co1lz.github.io/apex-tower-tycoon/

## What's New in v1.1 — Skyline Expansion
- **2 New Floors**: **Skyline Nightclub** (`★3`, laser beams + dancefloor, `+30%` adjacent Sky Spa/Holo-Arcade, `+35%` Night Peak) and **AI Research Core** (`★4`, holographic neural orb, `+35%` adjacent Quantum Vault, `+10%` global Tech boost).
- **Floor Reordering (`▲ Up` / `▼ Down`)**: Swap built floors inside the Floor Inspector to optimize adjacency synergies without demolishing.
- **Overdrive Rush Meter**: Click floors or collect VIPs to charge a `2.0×` Overdrive Rush (`2.5×` for 30s with Hyper-Rush Capacitors).
- **12 Executive Contracts**: Sequential goals displayed live on the viewport with instant cash & Blueprint rewards.
- **4 New Visual Upgrades**: Neon Architectural Lighting, Skyway Concourse bridge, Panoramic Gold Cabs, and Hyper-Rush Capacitors.
- **Live Synergy Previews & Arc Badges**: Build cards preview synergies for the next floor, and tower synergy arcs display exact `+XX%` badges.
- **3 New Achievements** (18 total) & clickable `v1.1` changelog modal.

## Features
- **Live Cutaway Skyscraper Canvas**: Watch glass elevators transport tenants across 14 uniquely illustrated floor types—from Artisan Coffee Bars and Bioluminescent Sky Gardens to Skyline Nightclubs, AI Research Cores, Quantum Server Vaults, and an Orbital Skydeck & Helipad.
- **Adjacency Synergies**: Place complementary floors next to each other to ignite pulsing green synergy links (`+20%` to `+35%` revenue boosts).
- **Elevator Traffic & Efficiency**: Keep lift capacity ahead of tenant demand with extra shafts, high-speed cables, panoramic gold cabs, and AI dispatch to unlock up to a `1.40×+` efficiency bonus.
- **Dynamic Day/Night Cycle & Rush Hours**: Morning, Day Peak, Evening Rush, and Night Life phases shift the skyline lighting and boost matching businesses.
- **VIP Arrivals & Executive Events**: Click arriving VIP Helicopters and Golden Limos for instant jackpots, and make executive decisions during timed events.
- **Star Ratings, Achievements & Prestige Cities**: Climb from ★1 to ★5, unlock 18 permanent-bonus achievements, and prestige with Blueprints into **Solstice Bay**, **Neo-Kyoto**, **Alpine Spire**, and **Ares Dome**.
- **Offline Earnings & Local Save**: Automatic `localStorage` saving (100% compatible with v1.0 saves) with offline income calculation plus JSON export/import.

## Synergy Cheat Sheet
| Floor | Synergy |
| --- | --- |
| ☕ Coffee Bar + 💻 Indie Studio / 📈 FinTech | `+25%` to both adjacent floors |
| 🛍️ Boutique Retail | `+30%` on Floors 1–3, `+25%` with Bistro / Holo-Arcade |
| 🌿 Sky Garden | `+20%` Eco Boost to ALL floors directly above & below |
| 🧊 Quantum Vault | `+35%` to adjacent FinTech, Indie Studio & AI Research Core |
| 🪩 Skyline Nightclub + 🏊 Sky Spa / 🕹️ Holo-Arcade | `+30%` to both adjacent floors |
| 🏊 Sky Spa + 🥂 Penthouse | `+25%` luxury synergy |
| 🏛️ Executive Boardroom | `+8%` global boost to ALL Commercial & Tech floors |
| 🧠 AI Research Core | `+10%` global boost to ALL Tech floors |
| 🚁 Orbital Skydeck (max 1) | `+25%` to top 3 floors & frequent VIP Helicopters |

## Controls
- **Click Floor**: Inspect breakdown, upgrade, demolish, or collect click bonus
- **Click `+ BUILD FLOOR #N`**: Build the currently selected floor type
- **Drag / Scroll**: Pan and zoom the tower camera
- **Keys**: `1`–`3` switch tabs · `T` top · `F` fit · `L` lobby · `B` build selected · `M` mute

## Local Development
Serve the directory with any static HTTP server (e.g., `npx serve .` or `python -m http.server 8080`) and open `http://localhost:8080`.
