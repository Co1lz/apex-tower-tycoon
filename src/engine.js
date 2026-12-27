import {
  GAME_VERSION,
  STARTING_CASH,
  BASE_FLOOR_CAP,
  SAVE_KEY,
  FLOOR_TYPES,
  FLOOR_MAP,
  UPGRADES,
  UPGRADE_MAP,
  STAR_MILESTONES,
  CITIES,
  EVENTS,
  ACHIEVEMENTS,
  CONTRACTS,
  PHASE_LABELS,
} from './config.js';

export class TowerEngine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.listeners = new Set();
    this.state = this._createFreshState();
    this.economy = this._emptyEconomy();
    this.vips = [];
    this.pendingEvent = null;
    this.eventTimer = 85;
    this.vipTimer = 18;
    this.saveTimer = 0;
    this.floorClickCooldowns = new Map();
    this.recalculateEconomy();
  }

  _createFreshState(keepEmpire = null) {
    return {
      version: GAME_VERSION,
      cash: STARTING_CASH,
      lifetimeEarned: keepEmpire ? keepEmpire.lifetimeEarned : 0,
      runEarned: 0,
      floors: [],
      upgrades: [],
      stars: 1,
      cityIndex: keepEmpire ? keepEmpire.cityIndex : 0,
      blueprints: keepEmpire ? keepEmpire.blueprints : 0,
      unlockedAchievements: keepEmpire ? [...keepEmpire.unlockedAchievements] : [],
      contractIndex: keepEmpire ? (keepEmpire.contractIndex || 0) : 0,
      overdriveCharge: 0,
      buffs: [],
      timeOfDay: 8.0, // 0..24
      lastSaveTs: Date.now(),
      stats: {
        floorsBuilt: keepEmpire ? keepEmpire.stats.floorsBuilt : 0,
        vipsCollected: keepEmpire ? keepEmpire.stats.vipsCollected : 0,
        eventsResolved: keepEmpire ? keepEmpire.stats.eventsResolved : 0,
        prestiges: keepEmpire ? keepEmpire.stats.prestiges : 0,
        clicks: keepEmpire ? keepEmpire.stats.clicks : 0,
        swaps: keepEmpire ? (keepEmpire.stats.swaps || 0) : 0,
        overdrives: keepEmpire ? (keepEmpire.stats.overdrives || 0) : 0,
        contractsCompleted: keepEmpire ? (keepEmpire.stats.contractsCompleted || 0) : 0,
      },
    };
  }

  _emptyEconomy() {
    return {
      incomePerSec: 0,
      tenants: 0,
      liftCapacity: 110,
      shafts: 1,
      cabSpeedMult: 1,
      elevatorEfficiency: 1,
      floorCap: BASE_FLOOR_CAP,
      synergyLinks: [],
      floorDetails: new Map(),
      phase: 'morning',
      phaseLabel: PHASE_LABELS.morning,
      activeBuffMult: 1,
      activeBuffLabel: null,
      cityMult: 1,
      blueprintMult: 1,
      achMult: 1,
      starMult: 1,
      globalUpgradeMult: 1,
      vipMult: 1,
      vipFreqMult: 1,
      autoVip: false,
      hasMetro: false,
      hasSpire: false,
      hasHelipad: false,
      hasNeonFacade: false,
      hasSkyBridge: false,
      hasGoldCabs: false,
      overdriveActive: false,
      overdriveRemaining: 0,
      overdriveMult: 2.0,
      overdriveDuration: 20,
    };
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(type, payload = {}) {
    if (typeof this.callbacks[type] === 'function') {
      this.callbacks[type](payload);
    }
    for (const fn of this.listeners) {
      fn(type, payload);
    }
  }

  getCurrentCity() {
    return CITIES[Math.min(this.state.cityIndex, CITIES.length - 1)] || CITIES[0];
  }

  getPhaseFromTime(hour) {
    if (hour >= 6 && hour < 11) return 'morning';
    if (hour >= 11 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21.5) return 'evening';
    return 'night';
  }

  getFloorCost(typeId) {
    const def = FLOOR_MAP[typeId];
    if (!def) return Infinity;
    const count = this.state.floors.filter((f) => f.typeId === typeId).length;
    if (def.maxCount && count >= def.maxCount) return Infinity;
    return Math.round(def.cost * Math.pow(def.costScale, count));
  }

  getUpgradeFloorCost(floorNum) {
    const floor = this.state.floors[floorNum - 1];
    if (!floor) return Infinity;
    return Math.round(floor.paidCost * 0.85 * Math.pow(1.48, floor.level - 1));
  }

  hasUpgrade(id) {
    return this.state.upgrades.includes(id);
  }

  canBuyUpgrade(id) {
    const u = UPGRADE_MAP[id];
    if (!u || this.hasUpgrade(id)) return false;
    if (u.requires && !this.hasUpgrade(u.requires)) return false;
    return this.state.cash >= u.cost;
  }

  recalculateEconomy({ checkProgress = true } = {}) {
    const s = this.state;
    const city = this.getCurrentCity();
    const phase = this.getPhaseFromTime(s.timeOfDay);

    let shafts = 1;
    let liftCapacity = 110;
    let cabSpeedMult = 1;
    let effCapBonus = 0;
    let globalUpgradeBonus = 0;
    let floorCapBonus = 0;
    let vipMult = 1;
    let vipFreqMult = 1;
    let autoVip = false;
    let nightEveningBonus = 0;
    let overdriveMult = 2.0;
    let overdriveDuration = 20;
    const catBonus = { commercial: 0, hospitality: 0, tech: 0, luxury: 0 };

    for (const uId of s.upgrades) {
      const u = UPGRADE_MAP[uId];
      if (!u) continue;
      if (u.shafts) shafts += u.shafts;
      if (u.liftCapacity) liftCapacity += u.liftCapacity;
      if (u.cabSpeedMult) cabSpeedMult *= u.cabSpeedMult;
      if (u.effCapBonus) effCapBonus += u.effCapBonus;
      if (u.globalMult) globalUpgradeBonus += u.globalMult;
      if (u.floorCapBonus) floorCapBonus += u.floorCapBonus;
      if (u.vipMult) vipMult *= u.vipMult;
      if (u.vipFreqMult) vipFreqMult *= u.vipFreqMult;
      if (u.autoVip) autoVip = true;
      if (u.nightEveningBonus) nightEveningBonus += u.nightEveningBonus;
      if (u.overdriveMult) overdriveMult = Math.max(overdriveMult, u.overdriveMult);
      if (u.overdriveDuration) overdriveDuration = Math.max(overdriveDuration, u.overdriveDuration);
      if (u.categoryBonus) {
        for (const [k, v] of Object.entries(u.categoryBonus)) {
          catBonus[k] = (catBonus[k] || 0) + v;
        }
      }
    }

    const starMilestone = STAR_MILESTONES.find((m) => m.stars === s.stars) || STAR_MILESTONES[0];
    let starCapBonus = 0;
    for (const m of STAR_MILESTONES) {
      if (m.stars <= s.stars) starCapBonus += m.capBonus;
    }
    const floorCap = BASE_FLOOR_CAP + starCapBonus + floorCapBonus;

    let tenants = 0;
    for (const f of s.floors) {
      const def = FLOOR_MAP[f.typeId];
      if (!def) continue;
      tenants += Math.round(def.tenants * (1 + (f.level - 1) * 0.15));
    }

    // Elevator efficiency scales 0.78 -> 1.20 (+effCapBonus)
    let elevatorEfficiency = 1.0;
    if (tenants > 0) {
      const ratio = liftCapacity / tenants;
      if (ratio >= 1.0) {
        elevatorEfficiency = Math.min(1.2 + effCapBonus, 1.0 + (ratio - 1.0) * 0.16);
      } else {
        elevatorEfficiency = Math.max(0.78, 0.78 + ratio * 0.22);
      }
    }

    const boardroomCount = s.floors.filter((f) => f.typeId === 'exec_boardroom').length;
    const aiCoreCount = s.floors.filter((f) => f.typeId === 'ai_core').length;
    const hasHelipad = s.floors.some((f) => f.typeId === 'skydeck_helipad');

    // Achievement bonus
    let achBonus = 0;
    for (const a of ACHIEVEMENTS) {
      if (s.unlockedAchievements.includes(a.id)) achBonus += a.bonus;
    }

    const blueprintMult = 1 + s.blueprints * 0.25;
    const cityMult = city.mult;
    const starMult = starMilestone.mult;
    const globalUpgradeMult = 1 + globalUpgradeBonus;
    const achMult = 1 + achBonus;

    // Active timed buffs
    let activeBuffMult = 1;
    let activeBuffLabel = null;
    let overdriveActive = false;
    let overdriveRemaining = 0;
    for (const b of s.buffs) {
      if (b.remaining > 0) {
        activeBuffMult *= b.mult;
        activeBuffLabel = b.label;
        if (b.isOverdrive) {
          overdriveActive = true;
          overdriveRemaining = Math.max(overdriveRemaining, b.remaining);
        }
      }
    }
    const nightFacadeMult = (nightEveningBonus > 0 && (phase === 'evening' || phase === 'night')) ? 1 + nightEveningBonus : 1;

    // Synergy computation
    const synergyLinks = [];
    const floorDetails = new Map();
    let totalIncome = 0;
    const totalFloors = s.floors.length;

    const addLink = (from, to, label, bonusPct) => {
      if (!synergyLinks.some((l) => l.fromFloor === from && l.toFloor === to && l.label === label)) {
        synergyLinks.push({ fromFloor: from, toFloor: to, label, bonusPct });
      }
    };

    for (let i = 0; i < totalFloors; i++) {
      const floor = s.floors[i];
      const floorNum = i + 1;
      const def = FLOOR_MAP[floor.typeId];
      if (!def) continue;

      const below = i > 0 ? s.floors[i - 1] : null;
      const above = i < totalFloors - 1 ? s.floors[i + 1] : null;
      const adj = [];
      if (below) adj.push({ floorNum: floorNum - 1, typeId: below.typeId });
      if (above) adj.push({ floorNum: floorNum + 1, typeId: above.typeId });

      const badges = [];
      let synBonus = 0;

      // Adjacency rules
      for (const neighbor of adj) {
        if (def.id === 'coffee_bar' && (neighbor.typeId === 'indie_studio' || neighbor.typeId === 'fintech_floor')) {
          synBonus += 0.25;
          badges.push({ label: 'Caffeine Synergy', pct: 25 });
          addLink(floorNum, neighbor.floorNum, 'Caffeine +25%', 25);
        }
        if (def.id === 'indie_studio' && neighbor.typeId === 'coffee_bar') {
          synBonus += 0.25;
          badges.push({ label: 'Caffeine Synergy', pct: 25 });
          addLink(neighbor.floorNum, floorNum, 'Caffeine +25%', 25);
        }
        if (def.id === 'fintech_floor' && neighbor.typeId === 'coffee_bar') {
          synBonus += 0.25;
          badges.push({ label: 'Caffeine Synergy', pct: 25 });
          addLink(neighbor.floorNum, floorNum, 'Caffeine +25%', 25);
        }
        if (def.id === 'boutique_retail' && (neighbor.typeId === 'bistro' || neighbor.typeId === 'holo_arcade')) {
          synBonus += 0.25;
          badges.push({ label: 'Foot Traffic', pct: 25 });
          addLink(floorNum, neighbor.floorNum, 'Foot Traffic +25%', 25);
        }
        if ((def.id === 'bistro' || def.id === 'holo_arcade') && neighbor.typeId === 'boutique_retail') {
          synBonus += 0.25;
          badges.push({ label: 'Foot Traffic', pct: 25 });
          addLink(neighbor.floorNum, floorNum, 'Foot Traffic +25%', 25);
        }
        if (def.id === 'bistro' && neighbor.typeId === 'holo_arcade') {
          synBonus += 0.25;
          badges.push({ label: 'Night Out', pct: 25 });
          addLink(floorNum, neighbor.floorNum, 'Night Out +25%', 25);
        }
        if (def.id === 'holo_arcade' && neighbor.typeId === 'bistro') {
          synBonus += 0.25;
          badges.push({ label: 'Night Out', pct: 25 });
          addLink(neighbor.floorNum, floorNum, 'Night Out +25%', 25);
        }
        if (neighbor.typeId === 'sky_garden' && def.id !== 'sky_garden') {
          synBonus += 0.20;
          badges.push({ label: 'Eco Boost', pct: 20 });
          addLink(neighbor.floorNum, floorNum, 'Eco +20%', 20);
        }
        if (neighbor.typeId === 'quantum_vault' && (def.id === 'fintech_floor' || def.id === 'indie_studio')) {
          synBonus += 0.35;
          badges.push({ label: 'Low-Latency', pct: 35 });
          addLink(neighbor.floorNum, floorNum, 'Quantum +35%', 35);
        }
        if (def.id === 'sky_spa' && neighbor.typeId === 'penthouse') {
          synBonus += 0.25;
          badges.push({ label: 'VIP Wellness', pct: 25 });
          addLink(neighbor.floorNum, floorNum, 'VIP Spa +25%', 25);
        }
        if (def.id === 'penthouse' && neighbor.typeId === 'sky_spa') {
          synBonus += 0.25;
          badges.push({ label: 'VIP Wellness', pct: 25 });
          addLink(neighbor.floorNum, floorNum, 'VIP Spa +25%', 25);
        }
        if (def.id === 'skyline_club' && (neighbor.typeId === 'sky_spa' || neighbor.typeId === 'holo_arcade')) {
          synBonus += 0.30;
          badges.push({ label: 'Afterparty Hub', pct: 30 });
          addLink(neighbor.floorNum, floorNum, 'Club +30%', 30);
        }
        if ((def.id === 'sky_spa' || def.id === 'holo_arcade') && neighbor.typeId === 'skyline_club') {
          synBonus += 0.30;
          badges.push({ label: 'Afterparty Hub', pct: 30 });
          addLink(floorNum, neighbor.floorNum, 'Club +30%', 30);
        }
        if (def.id === 'ai_core' && neighbor.typeId === 'quantum_vault') {
          synBonus += 0.35;
          badges.push({ label: 'Neural Cluster', pct: 35 });
          addLink(neighbor.floorNum, floorNum, 'Neural +35%', 35);
        }
      }

      // Positional bonuses
      if (def.id === 'boutique_retail' && floorNum <= 3) {
        synBonus += 0.30;
        badges.push({ label: 'Prime Ground Access', pct: 30 });
      }
      if (def.id === 'penthouse' && floorNum > Math.max(0, totalFloors - 3)) {
        synBonus += 0.20;
        badges.push({ label: 'Skyline View', pct: 20 });
      }
      if (hasHelipad && floorNum > Math.max(0, totalFloors - 3) && def.id !== 'skydeck_helipad') {
        synBonus += 0.25;
        badges.push({ label: 'Helipad Access', pct: 25 });
      }

      // Boardroom global Commercial & Tech boost
      if (boardroomCount > 0 && (def.category === 'commercial' || def.category === 'tech')) {
        const brPct = boardroomCount * 8;
        synBonus += brPct / 100;
        badges.push({ label: 'Boardroom Leadership', pct: brPct });
      }

      // AI Research Core global Tech boost
      if (aiCoreCount > 0 && def.category === 'tech') {
        const aiPct = aiCoreCount * 10;
        synBonus += aiPct / 100;
        badges.push({ label: 'AI Acceleration', pct: aiPct });
      }

      // Peak phase boost
      let phaseMult = 1.0;
      if (def.peakPhase && def.peakPhase === phase) {
        const pBonus = def.peakBonus ?? 0.2;
        phaseMult = 1 + pBonus;
        badges.push({ label: PHASE_LABELS[phase], pct: Math.round(pBonus * 100) });
      }

      const levelMult = Math.pow(1.42, floor.level - 1);
      const categoryMult = 1 + (catBonus[def.category] || 0);
      const baseAtLevel = def.baseIncome * levelMult;
      const synMult = 1 + synBonus;

      const finalIncome =
        baseAtLevel *
        synMult *
        phaseMult *
        nightFacadeMult *
        categoryMult *
        elevatorEfficiency *
        starMult *
        globalUpgradeMult *
        achMult *
        cityMult *
        blueprintMult *
        activeBuffMult;

      const floorTenants = Math.round(def.tenants * (1 + (floor.level - 1) * 0.15));

      floorDetails.set(floorNum, {
        floorNum,
        baseIncome: def.baseIncome,
        levelMult,
        baseAtLevel,
        synBonus,
        synMult,
        phaseMult,
        categoryMult,
        finalIncome,
        tenants: floorTenants,
        badges,
      });

      totalIncome += finalIncome;
    }

    this.economy = {
      incomePerSec: Number.isFinite(totalIncome) ? totalIncome : 0,
      tenants,
      liftCapacity,
      shafts,
      cabSpeedMult,
      elevatorEfficiency,
      floorCap,
      synergyLinks,
      floorDetails,
      phase,
      phaseLabel: PHASE_LABELS[phase],
      activeBuffMult,
      activeBuffLabel,
      cityMult,
      blueprintMult,
      achMult,
      starMult,
      globalUpgradeMult,
      vipMult,
      vipFreqMult,
      autoVip,
      hasMetro: this.hasUpgrade('underground_metro'),
      hasSpire: this.hasUpgrade('spire_crown'),
      hasHelipad,
      hasNeonFacade: this.hasUpgrade('neon_facade'),
      hasSkyBridge: this.hasUpgrade('sky_bridge'),
      hasGoldCabs: this.hasUpgrade('golden_elevators'),
      overdriveActive,
      overdriveRemaining,
      overdriveMult,
      overdriveDuration,
    };

    if (checkProgress) {
      this._checkStars();
      this._checkAchievements();
    }

    return this.economy;
  }

  _checkStars() {
    const s = this.state;
    const baseIncomeNoBuff = this.economy.activeBuffMult > 0
      ? this.economy.incomePerSec / this.economy.activeBuffMult
      : this.economy.incomePerSec;

    let earnedStars = s.stars;
    for (const m of STAR_MILESTONES) {
      if (m.stars > earnedStars && s.floors.length >= m.floors && baseIncomeNoBuff >= m.income) {
        earnedStars = m.stars;
      }
    }

    if (earnedStars > s.stars) {
      s.stars = earnedStars;
      const ms = STAR_MILESTONES.find((m) => m.stars === earnedStars);
      this.recalculateEconomy({ checkProgress: false });
      this._emit('starUp', { stars: earnedStars, milestone: ms });
    }
  }

  _checkAchievements() {
    const s = this.state;
    let newlyUnlocked = false;
    for (const a of ACHIEVEMENTS) {
      if (!s.unlockedAchievements.includes(a.id) && a.check(s, this.economy)) {
        s.unlockedAchievements.push(a.id);
        newlyUnlocked = true;
        this._emit('achievement', { achievement: a });
      }
    }
    if (newlyUnlocked) {
      this.recalculateEconomy({ checkProgress: false });
    }
  }

  buildFloor(typeId) {
    const def = FLOOR_MAP[typeId];
    if (!def) return { ok: false, reason: 'Unknown floor type' };
    if (def.starsReq > this.state.stars) return { ok: false, reason: `Requires ★${def.starsReq}` };
    if (this.state.floors.length >= this.economy.floorCap) {
      return { ok: false, reason: `Height cap (${this.economy.floorCap}F) reached` };
    }
    const cost = this.getFloorCost(typeId);
    if (!Number.isFinite(cost)) return { ok: false, reason: 'Maximum limit reached' };
    if (this.state.cash < cost) return { ok: false, reason: 'Insufficient funds' };

    const prevSyns = this.economy.synergyLinks.length;
    this.state.cash -= cost;
    const floorNum = this.state.floors.length + 1;
    this.state.floors.push({
      id: `${typeId}_${Date.now()}_${floorNum}`,
      typeId,
      level: 1,
      paidCost: cost,
      invested: cost,
    });
    this.state.stats.floorsBuilt += 1;

    this.recalculateEconomy();
    const newSyns = this.economy.synergyLinks.length;
    this._emit('floorBuilt', { floorNum, typeId, def, newSynergy: newSyns > prevSyns });
    this.save();
    return { ok: true, floorNum, newSynergy: newSyns > prevSyns };
  }

  upgradeFloor(floorNum) {
    const floor = this.state.floors[floorNum - 1];
    if (!floor) return { ok: false, reason: 'Floor not found' };
    const cost = this.getUpgradeFloorCost(floorNum);
    if (this.state.cash < cost) return { ok: false, reason: 'Insufficient funds' };

    this.state.cash -= cost;
    floor.level += 1;
    floor.invested += cost;
    this.recalculateEconomy();
    this._emit('floorUpgraded', { floorNum, level: floor.level, def: FLOOR_MAP[floor.typeId] });
    this.save();
    return { ok: true, level: floor.level };
  }

  previewBuildSynergies(typeId) {
    const def = FLOOR_MAP[typeId];
    if (!def) return [];
    const n = this.state.floors.length;
    const nextFloorNum = n + 1;
    const topFloor = n > 0 ? this.state.floors[n - 1] : null;
    const hints = [];

    if (topFloor) {
      const t = topFloor.typeId;
      if (def.id === 'coffee_bar' && (t === 'indie_studio' || t === 'fintech_floor')) hints.push(`Caffeine +25% (F${n})`);
      if ((def.id === 'indie_studio' || def.id === 'fintech_floor') && t === 'coffee_bar') hints.push(`Caffeine +25% (F${n})`);
      if (def.id === 'boutique_retail' && (t === 'bistro' || t === 'holo_arcade')) hints.push(`Foot Traffic +25% (F${n})`);
      if ((def.id === 'bistro' || def.id === 'holo_arcade') && t === 'boutique_retail') hints.push(`Foot Traffic +25% (F${n})`);
      if ((def.id === 'bistro' && t === 'holo_arcade') || (def.id === 'holo_arcade' && t === 'bistro')) hints.push(`Night Out +25% (F${n})`);
      if (t === 'sky_garden' && def.id !== 'sky_garden') hints.push(`Eco +20% (F${n})`);
      if (def.id === 'sky_garden' && t !== 'sky_garden') hints.push(`Boosts F${n} +20%`);
      if (t === 'quantum_vault' && (def.id === 'fintech_floor' || def.id === 'indie_studio' || def.id === 'ai_core')) hints.push(`Quantum +35% (F${n})`);
      if (def.id === 'quantum_vault' && (t === 'fintech_floor' || t === 'indie_studio' || t === 'ai_core')) hints.push(`Boosts F${n} +35%`);
      if ((def.id === 'sky_spa' && t === 'penthouse') || (def.id === 'penthouse' && t === 'sky_spa')) hints.push(`VIP Spa +25% (F${n})`);
      if ((def.id === 'skyline_club' && (t === 'sky_spa' || t === 'holo_arcade')) || ((def.id === 'sky_spa' || def.id === 'holo_arcade') && t === 'skyline_club')) {
        hints.push(`Club +30% (F${n})`);
      }
    }

    if (def.id === 'boutique_retail' && nextFloorNum <= 3) hints.push('Prime Ground +30%');
    if (def.id === 'penthouse') hints.push('Skyline View +20%');
    if (def.id === 'exec_boardroom') hints.push('All Comm/Tech +8%');
    if (def.id === 'ai_core') hints.push('All Tech +10%');
    if (def.id === 'skydeck_helipad') hints.push('Top 3 Floors +25%');

    return hints;
  }

  moveFloor(floorNum, delta) {
    const idx = floorNum - 1;
    const targetIdx = idx + delta;
    if (idx < 0 || idx >= this.state.floors.length) return { ok: false, reason: 'Floor not found' };
    if (targetIdx < 0 || targetIdx >= this.state.floors.length) return { ok: false, reason: 'Cannot move further' };

    const prevSyns = this.economy.synergyLinks.length;
    const temp = this.state.floors[idx];
    this.state.floors[idx] = this.state.floors[targetIdx];
    this.state.floors[targetIdx] = temp;
    this.state.stats.swaps = (this.state.stats.swaps || 0) + 1;

    this.recalculateEconomy();
    const newSyns = this.economy.synergyLinks.length;
    this._emit('floorMoved', {
      fromFloor: floorNum,
      toFloor: targetIdx + 1,
      newSynergy: newSyns > prevSyns,
    });
    this.save();
    return { ok: true, newFloorNum: targetIdx + 1, newSynergy: newSyns > prevSyns };
  }

  _addOverdriveCharge(amount) {
    if (this.economy.overdriveActive) return false;
    this.state.overdriveCharge = Math.min(100, (this.state.overdriveCharge || 0) + amount);
    if (this.state.overdriveCharge >= 100) {
      this.state.overdriveCharge = 0;
      const mult = this.economy.overdriveMult;
      const duration = this.economy.overdriveDuration;
      this.state.buffs.push({
        label: `OVERDRIVE ${mult.toFixed(1)}×`,
        mult,
        remaining: duration,
        total: duration,
        isOverdrive: true,
      });
      this.state.stats.overdrives = (this.state.stats.overdrives || 0) + 1;
      this.recalculateEconomy();
      this._emit('overdriveTriggered', { mult, duration });
      return true;
    }
    return false;
  }

  getCurrentContract() {
    const idx = this.state.contractIndex || 0;
    if (idx >= CONTRACTS.length) return null;
    const contract = CONTRACTS[idx];
    const current = contract.progress(this.state, this.economy);
    return {
      contract,
      current,
      target: contract.target,
      complete: current >= contract.target,
      index: idx,
      total: CONTRACTS.length,
    };
  }

  claimContract() {
    const info = this.getCurrentContract();
    if (!info || !info.complete) return { ok: false, reason: 'Contract not complete yet' };

    const { contract } = info;
    let cashReward = 0;
    let bpReward = 0;
    if (contract.rewardCash) {
      cashReward = contract.rewardCash;
      this.state.cash += cashReward;
      this.state.lifetimeEarned += cashReward;
      this.state.runEarned += cashReward;
    }
    if (contract.rewardBlueprints) {
      bpReward = contract.rewardBlueprints;
      this.state.blueprints += bpReward;
    }

    this.state.contractIndex = (this.state.contractIndex || 0) + 1;
    this.state.stats.contractsCompleted = (this.state.stats.contractsCompleted || 0) + 1;
    this.recalculateEconomy();
    this._emit('contractClaimed', { contract, cashReward, bpReward });
    this.save();
    return { ok: true, contract, cashReward, bpReward };
  }

  demolishFloor(floorNum) {
    if (floorNum < 1 || floorNum > this.state.floors.length) {
      return { ok: false, reason: 'Floor not found' };
    }
    const [removed] = this.state.floors.splice(floorNum - 1, 1);
    const refund = Math.round((removed.invested || removed.paidCost || 0) * 0.6);
    this.state.cash += refund;
    this.recalculateEconomy();
    this._emit('floorDemolished', { floorNum, refund, def: FLOOR_MAP[removed.typeId] });
    this.save();
    return { ok: true, refund };
  }

  buyUpgrade(upgradeId) {
    const u = UPGRADE_MAP[upgradeId];
    if (!u || this.hasUpgrade(upgradeId)) return { ok: false, reason: 'Already owned' };
    if (u.requires && !this.hasUpgrade(u.requires)) return { ok: false, reason: 'Missing prerequisite' };
    if (this.state.cash < u.cost) return { ok: false, reason: 'Insufficient funds' };

    this.state.cash -= u.cost;
    this.state.upgrades.push(upgradeId);
    this.recalculateEconomy();
    this._emit('upgradeBought', { upgrade: u });
    this.save();
    return { ok: true, upgrade: u };
  }

  clickFloor(floorNum) {
    const detail = this.economy.floorDetails.get(floorNum);
    if (!detail) return { ok: false, amount: 0 };
    const now = Date.now();
    const last = this.floorClickCooldowns.get(floorNum) || 0;
    const cooldownMs = 280;
    if (now - last < cooldownMs) return { ok: false, amount: 0 };
    this.floorClickCooldowns.set(floorNum, now);

    const amount = Math.max(12, Math.round(detail.finalIncome * 1.4));
    this.state.cash += amount;
    this.state.lifetimeEarned += amount;
    this.state.runEarned += amount;
    this.state.stats.clicks += 1;
    this._addOverdriveCharge(14);
    this._emit('cashCollected', { floorNum, amount, source: 'floor' });
    return { ok: true, amount };
  }

  spawnVip(kind = null) {
    const chosenKind = kind || (this.economy.hasHelipad || (this.state.floors.length >= 6 && Math.random() < 0.55) ? 'heli' : 'limo');
    const baseReward = Math.max(180, this.economy.incomePerSec * 14);
    const reward = Math.round(baseReward * this.economy.vipMult * (chosenKind === 'heli' ? 1.35 : 1.0));
    const vip = {
      id: `vip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: chosenKind,
      progress: 0, // 0..1 across screen
      dir: Math.random() < 0.5 ? 1 : -1,
      duration: chosenKind === 'heli' ? 14 : 15,
      reward,
      age: 0,
      collected: false,
    };
    this.vips.push(vip);
    this._emit('vipSpawned', { vip });
    return vip;
  }

  collectVip(vipId) {
    const idx = this.vips.findIndex((v) => v.id === vipId);
    if (idx === -1) return { ok: false, amount: 0 };
    const vip = this.vips[idx];
    this.vips.splice(idx, 1);
    this.state.cash += vip.reward;
    this.state.lifetimeEarned += vip.reward;
    this.state.runEarned += vip.reward;
    this.state.stats.vipsCollected += 1;
    this._addOverdriveCharge(25);
    this._checkAchievements();
    this._emit('vipCollected', { vip, amount: vip.reward });
    return { ok: true, amount: vip.reward, vip };
  }

  triggerRandomEvent() {
    if (this.pendingEvent || this.state.floors.length < 2) return null;
    const ev = EVENTS[Math.floor(Math.random() * EVENTS.length)];
    this.pendingEvent = ev;
    this._emit('eventTriggered', { event: ev });
    return ev;
  }

  resolveEvent(choiceIdx) {
    if (!this.pendingEvent) return { ok: false };
    const ev = this.pendingEvent;
    const choice = ev.choices[choiceIdx];
    if (!choice) return { ok: false };

    let cashDelta = 0;
    if (choice.cashSeconds) {
      const baseRate = Math.max(20, this.economy.incomePerSec / Math.max(1, this.economy.activeBuffMult));
      cashDelta = Math.round(baseRate * choice.cashSeconds);
      if (cashDelta < 0) {
        this.state.cash = Math.max(0, this.state.cash + cashDelta);
      } else {
        this.state.cash += cashDelta;
        this.state.lifetimeEarned += cashDelta;
        this.state.runEarned += cashDelta;
      }
    }

    if (choice.buff) {
      this.state.buffs.push({
        label: choice.buff.label,
        mult: choice.buff.mult,
        remaining: choice.buff.duration,
        total: choice.buff.duration,
      });
    }

    this.state.stats.eventsResolved += 1;
    this.pendingEvent = null;
    this.eventTimer = 75 + Math.random() * 35;
    this.recalculateEconomy();
    this._emit('eventResolved', { event: ev, choice, cashDelta });
    this.save();
    return { ok: true, cashDelta, buff: choice.buff || null };
  }

  getPrestigePreview() {
    const earned = this.state.runEarned;
    // Earn Blueprints starting from $250K run earnings
    const bpGain = earned >= 250_000 ? Math.floor(Math.pow(earned / 250_000, 0.45) * 2) : 0;
    const totalBpAfter = this.state.blueprints + bpGain;
    let nextCityIdx = this.state.cityIndex;
    for (let i = CITIES.length - 1; i >= 0; i--) {
      if (totalBpAfter >= CITIES[i].reqBlueprints && i > nextCityIdx) {
        nextCityIdx = i;
        break;
      }
    }
    const nextCity = CITIES[nextCityIdx];
    const canPrestige = bpGain >= 1;
    return {
      canPrestige,
      bpGain,
      totalBpAfter,
      currentCity: this.getCurrentCity(),
      nextCity,
      movesToNewCity: nextCityIdx > this.state.cityIndex,
    };
  }

  prestigeToNextCity() {
    const preview = this.getPrestigePreview();
    if (!preview.canPrestige) return { ok: false, reason: 'Earn at least $250K in this run to prestige.' };

    const newBlueprints = preview.totalBpAfter;
    let newCityIndex = this.state.cityIndex;
    for (let i = 0; i < CITIES.length; i++) {
      if (newBlueprints >= CITIES[i].reqBlueprints) {
        newCityIndex = Math.max(newCityIndex, i);
      }
    }

    const keep = {
      lifetimeEarned: this.state.lifetimeEarned,
      cityIndex: newCityIndex,
      blueprints: newBlueprints,
      unlockedAchievements: [...this.state.unlockedAchievements],
      contractIndex: this.state.contractIndex || 0,
      stats: {
        ...this.state.stats,
        prestiges: (this.state.stats.prestiges || 0) + 1,
      },
    };

    this.state = this._createFreshState(keep);
    this.vips = [];
    this.pendingEvent = null;
    this.recalculateEconomy();
    this._emit('prestiged', { city: this.getCurrentCity(), blueprints: newBlueprints, gain: preview.bpGain });
    this.save();
    return { ok: true, city: this.getCurrentCity(), gain: preview.bpGain };
  }

  update(dtRaw) {
    const dt = Math.min(Math.max(dtRaw, 0), 0.25);

    // Day/night clock: 1 full 24h cycle every 180 real seconds
    const prevPhase = this.economy.phase;
    this.state.timeOfDay = (this.state.timeOfDay + (dt * 24) / 180) % 24;
    const newPhase = this.getPhaseFromTime(this.state.timeOfDay);

    // Tick buffs
    let buffsChanged = false;
    for (let i = this.state.buffs.length - 1; i >= 0; i--) {
      this.state.buffs[i].remaining -= dt;
      if (this.state.buffs[i].remaining <= 0) {
        this.state.buffs.splice(i, 1);
        buffsChanged = true;
      }
    }

    if (prevPhase !== newPhase || buffsChanged) {
      this.recalculateEconomy();
    }

    // Gentle Overdrive meter decay when inactive
    if (!this.economy.overdriveActive && this.state.overdriveCharge > 0) {
      this.state.overdriveCharge = Math.max(0, this.state.overdriveCharge - 2.5 * dt);
    }

    // Passive income
    const earn = this.economy.incomePerSec * dt;
    if (earn > 0) {
      this.state.cash += earn;
      this.state.lifetimeEarned += earn;
      this.state.runEarned += earn;
    }

    // Update VIPs
    for (let i = this.vips.length - 1; i >= 0; i--) {
      const v = this.vips[i];
      v.age += dt;
      v.progress += dt / v.duration;
      if (this.economy.autoVip && v.age >= 4) {
        this.collectVip(v.id);
        continue;
      }
      if (v.progress >= 1) {
        this.vips.splice(i, 1);
      }
    }

    // VIP spawner
    if (this.state.floors.length >= 1) {
      this.vipTimer -= dt * this.economy.vipFreqMult * (this.economy.hasHelipad ? 1.45 : 1);
      if (this.vipTimer <= 0) {
        this.spawnVip();
        this.vipTimer = 26 + Math.random() * 18;
      }
    }

    // Event scheduler
    if (!this.pendingEvent && this.state.floors.length >= 2) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this.triggerRandomEvent();
      }
    }

    // Periodic autosave + milestone check
    this.saveTimer += dt;
    if (this.saveTimer >= 5) {
      this.saveTimer = 0;
      this._checkStars();
      this._checkAchievements();
      this.save();
    }
  }

  save() {
    try {
      this.state.lastSaveTs = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore storage quota errors
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { loaded: false, offlineEarned: 0, awaySeconds: 0 };
      const parsed = JSON.parse(raw);
      return this._applySaveObject(parsed);
    } catch {
      return { loaded: false, offlineEarned: 0, awaySeconds: 0 };
    }
  }

  _applySaveObject(parsed) {
    if (!parsed || typeof parsed !== 'object') {
      return { loaded: false, offlineEarned: 0, awaySeconds: 0 };
    }
    const fresh = this._createFreshState();
    this.state = {
      ...fresh,
      ...parsed,
      version: GAME_VERSION,
      contractIndex: typeof parsed.contractIndex === 'number' ? parsed.contractIndex : 0,
      overdriveCharge: typeof parsed.overdriveCharge === 'number' ? parsed.overdriveCharge : 0,
      floors: Array.isArray(parsed.floors) ? parsed.floors.filter((f) => FLOOR_MAP[f.typeId]) : [],
      upgrades: Array.isArray(parsed.upgrades) ? parsed.upgrades.filter((id) => UPGRADE_MAP[id]) : [],
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      buffs: Array.isArray(parsed.buffs) ? parsed.buffs.filter((b) => b && b.remaining > 0) : [],
      stats: { ...fresh.stats, ...(parsed.stats || {}) },
    };
    this.vips = [];
    this.pendingEvent = null;
    this.recalculateEconomy();

    let offlineEarned = 0;
    let awaySeconds = 0;
    if (parsed.lastSaveTs && this.economy.incomePerSec > 0) {
      const rawAway = (Date.now() - parsed.lastSaveTs) / 1000;
      if (rawAway >= 60) {
        awaySeconds = Math.min(rawAway, 8 * 3600);
        const rateWithoutBuff = this.economy.incomePerSec / Math.max(1, this.economy.activeBuffMult);
        offlineEarned = Math.round(rateWithoutBuff * awaySeconds * 0.5);
        this.state.cash += offlineEarned;
        this.state.lifetimeEarned += offlineEarned;
        this.state.runEarned += offlineEarned;
      }
    }
    this.save();
    return { loaded: true, offlineEarned, awaySeconds };
  }

  exportSave() {
    this.state.lastSaveTs = Date.now();
    return JSON.stringify(this.state, null, 2);
  }

  importSave(jsonText) {
    try {
      const parsed = JSON.parse(jsonText);
      const res = this._applySaveObject(parsed);
      this._emit('saveImported', res);
      return res;
    } catch {
      return { loaded: false, error: 'Invalid JSON file' };
    }
  }

  resetSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore
    }
    this.state = this._createFreshState();
    this.vips = [];
    this.pendingEvent = null;
    this.eventTimer = 85;
    this.vipTimer = 18;
    this.recalculateEconomy();
    this._emit('saveReset');
    this.save();
  }
}

export { FLOOR_TYPES, UPGRADES, STAR_MILESTONES, CITIES, ACHIEVEMENTS, CONTRACTS };
