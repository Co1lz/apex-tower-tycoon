import {
  FLOOR_TYPES,
  FLOOR_MAP,
  UPGRADES,
  STAR_MILESTONES,
  CITIES,
  ACHIEVEMENTS,
  CHANGELOG_V1_1,
  formatMoney,
  formatRate,
} from './config.js';
import { AudioSynth } from './audio.js';
import { TowerEngine } from './engine.js';
import { TowerRenderer } from './renderer.js';

const audio = new AudioSynth();
let selectedTypeId = 'coffee_bar';
let selectedCategory = 'all';
let inspectedFloorNum = null;
let activeTab = 'build';

const $ = (id) => document.getElementById(id);

function showToast(msg, variant = 'gold') {
  const container = $('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${variant}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

const engine = new TowerEngine({
  floorBuilt({ floorNum, def, newSynergy }) {
    audio.playBuild();
    if (newSynergy) {
      audio.playSynergy();
      showToast(`✨ Synergy activated on Floor #${floorNum}!`, 'emerald');
    } else {
      showToast(`Built Floor #${floorNum}: ${def.icon} ${def.name}`, 'gold');
    }
    renderer.triggerBuildBurst(floorNum, def.accent);
    renderer.spawnPopup(floorNum, `+FLOOR #${floorNum}`, '#7ef2ff');
    renderer.focusTop();
    renderUILists();
  },
  floorUpgraded({ floorNum, level, def }) {
    audio.playUpgrade();
    renderer.triggerBuildBurst(floorNum, '#38e8ff');
    renderer.spawnPopup(floorNum, `LV.${level}!`, '#ffe082');
    showToast(`${def.icon} Floor #${floorNum} upgraded to Lv.${level}`, 'cyan');
    updateInspector();
    renderUILists();
  },
  floorDemolished({ refund, def }) {
    audio.playDemolish();
    inspectedFloorNum = null;
    renderer.setSelectedFloor(null);
    $('floor-inspector').classList.add('hidden');
    showToast(`Demolished ${def.name} · Refunded ${formatMoney(refund)}`, 'danger');
    renderUILists();
  },
  floorMoved({ toFloor, newSynergy }) {
    audio.playSwap();
    inspectedFloorNum = toFloor;
    renderer.setSelectedFloor(toFloor);
    renderer.triggerBuildBurst(toFloor, newSynergy ? '#34d399' : '#38e8ff');
    if (newSynergy) {
      audio.playSynergy();
      showToast(`✨ Floor swapped to #${toFloor} — NEW synergy ignited!`, 'emerald');
    } else {
      showToast(`🔀 Moved floor to #${toFloor}`, 'cyan');
    }
    updateInspector();
    renderUILists();
  },
  overdriveTriggered({ mult, duration }) {
    audio.playOverdrive();
    showToast(`🔥 OVERDRIVE RUSH! ${mult.toFixed(1)}× income for ${duration}s!`, 'gold');
  },
  contractClaimed({ contract, cashReward, bpReward }) {
    audio.playContract();
    const rewardText = bpReward ? `+${bpReward} BP` : `+${formatMoney(cashReward)}`;
    showToast(`📋 Contract complete: ${contract.title} (${rewardText})`, 'emerald');
    renderUILists();
  },
  upgradeBought({ upgrade }) {
    audio.playUpgrade();
    showToast(`⚡ Upgrade online: ${upgrade.name}`, 'cyan');
    renderUILists();
  },
  cashCollected({ floorNum, amount }) {
    audio.playCash();
    renderer.spawnPopup(floorNum, `+${formatMoney(amount)}`, '#ffe082');
  },
  vipSpawned({ vip }) {
    showToast(`${vip.kind === 'heli' ? '🚁 VIP Helicopter' : '🚘 Golden Limo'} arriving — click to claim!`, 'gold');
  },
  vipCollected({ amount, vip }) {
    audio.playVip();
    renderer.spawnPopup('vip', `VIP +${formatMoney(amount)}!`, '#ffe082');
    showToast(`${vip.kind === 'heli' ? '🚁' : '🚘'} Collected VIP Bonus: ${formatMoney(amount)}`, 'emerald');
  },
  eventTriggered({ event }) {
    audio.playEvent();
    openEventModal(event);
  },
  eventResolved({ choice, cashDelta }) {
    if (cashDelta > 0) showToast(`Event reward: +${formatMoney(cashDelta)}`, 'emerald');
    else if (choice.buff) showToast(`⚡ ${choice.buff.label} active!`, 'cyan');
    else showToast('Decision executed.', 'gold');
  },
  starUp({ stars, milestone }) {
    audio.playStarUp();
    showToast(`🌟 PROMOTED TO ★${stars}! ${milestone?.reward || ''}`, 'gold');
    renderUILists();
  },
  achievement({ achievement }) {
    showToast(`🏆 Achievement: ${achievement.title} (+${Math.round(achievement.bonus * 100)}%)`, 'emerald');
  },
  prestiged({ city, gain }) {
    audio.playStarUp();
    inspectedFloorNum = null;
    renderer.setSelectedFloor(null);
    $('floor-inspector').classList.add('hidden');
    renderer.focusLobby();
    showToast(`🌎 Prestiged to ${city.name}! +${gain} Blueprints`, 'cyan');
    renderUILists();
  },
});

const renderer = new TowerRenderer($('tower-canvas'), engine, {
  onFloorClick(floorNum) {
    inspectedFloorNum = floorNum;
    renderer.setSelectedFloor(floorNum);
    engine.clickFloor(floorNum);
    updateInspector();
  },
  onBuildSlotClick() {
    const res = engine.buildFloor(selectedTypeId);
    if (!res.ok) showToast(res.reason, 'danger');
  },
  onVipClick(id) {
    engine.collectVip(id);
  },
  onEmptyClick() {
    inspectedFloorNum = null;
    renderer.setSelectedFloor(null);
    $('floor-inspector').classList.add('hidden');
  },
});

function formatClock(hour) {
  const hh = Math.floor(hour) % 24;
  const mm = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function updateHUD() {
  const s = engine.state;
  const eco = engine.economy;
  const city = engine.getCurrentCity();

  $('hud-city-badge').textContent = `${city.name} · ${city.mult}×`;
  $('hud-cash').textContent = formatMoney(s.cash);
  $('hud-income').textContent = formatRate(eco.incomePerSec);

  const buffPill = $('hud-buff-pill');
  if (eco.activeBuffMult > 1.001) {
    const topBuff = s.buffs[s.buffs.length - 1];
    buffPill.textContent = `⚡ ${eco.activeBuffMult.toFixed(2)}× (${Math.ceil(topBuff?.remaining || 0)}s)`;
    buffPill.classList.remove('hidden');
  } else {
    buffPill.classList.add('hidden');
  }

  $('hud-stars').innerHTML = `★${s.stars} <small class="muted">${s.floors.length}/${eco.floorCap}F</small>`;
  const effPct = Math.round(eco.elevatorEfficiency * 100);
  const effEl = $('hud-efficiency');
  effEl.innerHTML = `<span class="${effPct < 95 ? 'accent-danger' : effPct > 102 ? 'accent-emerald' : ''}">${effPct}%</span> <small class="muted">${eco.tenants}</small>`;

  $('hud-phase-label').textContent = eco.phaseLabel;
  $('hud-clock').textContent = formatClock(s.timeOfDay);

  // Ticker
  const ticker = $('ticker-text');
  if (s.floors.length === 0) {
    ticker.textContent = 'Grand Lobby open — build Floor #1 to start earning!';
  } else if (eco.activeBuffLabel) {
    ticker.textContent = `Active surge: ${eco.activeBuffLabel} (${eco.activeBuffMult.toFixed(2)}× revenue)`;
  } else if (eco.elevatorEfficiency < 0.95) {
    ticker.textContent = 'Lift congestion detected — add an Elevator Shaft in Upgrades!';
  } else {
    ticker.textContent = `${eco.phaseLabel} · ${city.name} · Next floor #${s.floors.length + 1}`;
  }

  const synPill = $('synergy-pill');
  if (eco.synergyLinks.length > 0) {
    synPill.classList.remove('hidden');
    $('synergy-count').textContent = eco.synergyLinks.length;
  } else {
    synPill.classList.add('hidden');
  }

  const bpPill = $('blueprint-pill');
  if (s.blueprints > 0) {
    bpPill.classList.remove('hidden');
    $('blueprint-count').textContent = s.blueprints;
  } else {
    bpPill.classList.add('hidden');
  }

  // Active Executive Contract pill (v1.1)
  const cPill = $('contract-pill');
  const cInfo = engine.getCurrentContract();
  if (cInfo) {
    cPill.classList.remove('hidden');
    cPill.classList.toggle('ready', cInfo.complete);
    const rewardTxt = cInfo.contract.rewardBlueprints
      ? `+${cInfo.contract.rewardBlueprints} BP`
      : `+${formatMoney(cInfo.contract.rewardCash)}`;
    cPill.textContent = cInfo.complete
      ? `🎁 Claim: ${cInfo.contract.title} (${rewardTxt})`
      : `📋 ${cInfo.contract.title}: ${cInfo.current}/${cInfo.target} (${rewardTxt})`;
  } else {
    cPill.classList.add('hidden');
  }

  // Overdrive Rush Meter pill (v1.1)
  const odPill = $('overdrive-pill');
  const odFill = $('overdrive-bar-fill');
  const odLabel = $('overdrive-label');
  if (eco.overdriveActive) {
    odPill.classList.remove('hidden');
    odPill.classList.add('active');
    odLabel.textContent = `🔥 ${eco.overdriveMult.toFixed(1)}× (${Math.ceil(eco.overdriveRemaining)}s)`;
    odFill.style.width = `${Math.min(100, (eco.overdriveRemaining / eco.overdriveDuration) * 100)}%`;
  } else if (s.overdriveCharge > 0.5) {
    odPill.classList.remove('hidden');
    odPill.classList.remove('active');
    odLabel.textContent = `🔥 ${Math.floor(s.overdriveCharge)}%`;
    odFill.style.width = `${Math.min(100, s.overdriveCharge)}%`;
  } else {
    odPill.classList.add('hidden');
  }

  // Upgrade & Empire tab badges
  const affordableUpgrades = UPGRADES.filter((u) => engine.canBuyUpgrade(u.id)).length;
  const ub = $('badge-upgrades');
  if (affordableUpgrades > 0) {
    ub.textContent = affordableUpgrades;
    ub.classList.remove('hidden');
  } else {
    ub.classList.add('hidden');
  }

  const prest = engine.getPrestigePreview();
  $('badge-empire').classList.toggle('hidden', !prest.canPrestige);

  // Update selected build bar dynamically
  const selDef = FLOOR_MAP[selectedTypeId] || FLOOR_TYPES[0];
  const selCost = engine.getFloorCost(selDef.id);
  const atCap = s.floors.length >= eco.floorCap;
  $('sel-icon').textContent = selDef.icon;
  $('sel-name').textContent = selDef.name;
  $('sel-sub').textContent = `Floor #${s.floors.length + 1} · Base +${formatMoney(selDef.baseIncome)}/s`;
  const selPreview = $('sel-preview');
  const previewHints = engine.previewBuildSynergies(selDef.id);
  if (!atCap && selDef.starsReq <= s.stars && previewHints.length > 0) {
    selPreview.textContent = `✨ ${previewHints.slice(0, 2).join(' · ')}`;
    selPreview.classList.remove('hidden');
  } else {
    selPreview.classList.add('hidden');
  }
  const bBtn = $('btn-build-selected');
  if (atCap) {
    bBtn.textContent = 'Cap Reached';
    bBtn.disabled = true;
  } else if (!Number.isFinite(selCost)) {
    bBtn.textContent = 'Maxed';
    bBtn.disabled = true;
  } else {
    bBtn.textContent = `Build ${formatMoney(selCost)}`;
    bBtn.disabled = s.cash < selCost || selDef.starsReq > s.stars;
  }

  // Live affordability toggles inside build/upgrades lists
  document.querySelectorAll('[data-floor-cost]').forEach((el) => {
    const id = el.dataset.floorCost;
    const cost = engine.getFloorCost(id);
    el.classList.toggle('cannot-afford', s.cash < cost);
  });
  document.querySelectorAll('[data-quick-build]').forEach((btn) => {
    const id = btn.dataset.quickBuild;
    const cost = engine.getFloorCost(id);
    btn.disabled = s.cash < cost || s.floors.length >= eco.floorCap || !Number.isFinite(cost);
  });
  document.querySelectorAll('[data-upgrade-btn]').forEach((btn) => {
    const id = btn.dataset.upgradeBtn;
    btn.disabled = !engine.canBuyUpgrade(id);
  });

  if (inspectedFloorNum !== null) {
    const upgBtn = $('insp-upgrade');
    if (upgBtn) upgBtn.disabled = s.cash < engine.getUpgradeFloorCost(inspectedFloorNum);
  }
}

function renderBuildList() {
  const s = engine.state;
  const eco = engine.economy;
  const capWarn = $('cap-warning');
  if (s.floors.length >= eco.floorCap) {
    capWarn.classList.remove('hidden');
    capWarn.textContent = `Tower height cap (${eco.floorCap}F) reached! Buy Seismic Dampeners or earn another Star to build higher.`;
  } else {
    capWarn.classList.add('hidden');
  }

  const list = $('build-list');
  list.innerHTML = '';

  const filtered = FLOOR_TYPES.filter((f) => selectedCategory === 'all' || f.category === selectedCategory);
  for (const f of filtered) {
    const locked = f.starsReq > s.stars;
    const count = s.floors.filter((x) => x.typeId === f.id).length;
    const cost = engine.getFloorCost(f.id);
    const maxed = f.maxCount && count >= f.maxCount;
    const card = document.createElement('div');
    card.className = `floor-card ${selectedTypeId === f.id ? 'selected' : ''} ${locked ? 'locked' : ''}`;
    const previewHints = (!locked && !maxed) ? engine.previewBuildSynergies(f.id) : [];
    card.innerHTML = `
      <div class="card-top">
        <div class="card-title-group">
          <div class="card-emoji cat-${f.category}">${f.icon}</div>
          <div>
            <div class="card-name">${f.name}</div>
            <div class="card-meta">
              <span class="tag-cat">${f.category}</span>
              <span>${count} built</span>
            </div>
          </div>
        </div>
        <div class="card-income">
          <strong class="tabular-nums">+${formatMoney(f.baseIncome)}/s</strong>
          <span>${f.tenants} tenants</span>
        </div>
      </div>
      <div class="card-synergy-hint">${f.synergyHint}</div>
      ${previewHints.length ? `<div><span class="card-preview-badge">✨ Next floor: ${previewHints.slice(0, 2).join(' · ')}</span></div>` : ''}
      <div class="card-footer">
        <span class="cost-label tabular-nums ${s.cash < cost ? 'cannot-afford' : ''}" data-floor-cost="${f.id}">
          ${locked ? `🔒 Requires ★${f.starsReq}` : maxed ? 'Max 1 per tower' : formatMoney(cost)}
        </span>
        ${locked || maxed ? '' : `<button class="btn btn-gold btn-sm quick-build-btn" data-quick-build="${f.id}" ${s.cash < cost || s.floors.length >= eco.floorCap ? 'disabled' : ''}>Build</button>`}
      </div>
    `;
    card.addEventListener('click', (e) => {
      if (locked) return;
      selectedTypeId = f.id;
      if (e.target.classList.contains('quick-build-btn')) {
        const res = engine.buildFloor(f.id);
        if (!res.ok) showToast(res.reason, 'danger');
      } else {
        renderBuildList();
        updateHUD();
      }
    });
    list.appendChild(card);
  }
}

function renderUpgradesList() {
  const eco = engine.economy;
  $('upgrades-summary').innerHTML = `
    <div class="mini-stat"><span>Shafts</span><strong>${eco.shafts}/4</strong></div>
    <div class="mini-stat"><span>Capacity</span><strong>${eco.liftCapacity}</strong></div>
    <div class="mini-stat"><span>Height Cap</span><strong>${eco.floorCap}F</strong></div>
  `;

  const list = $('upgrades-list');
  list.innerHTML = '';

  for (const u of UPGRADES) {
    const owned = engine.hasUpgrade(u.id);
    const reqMet = !u.requires || engine.hasUpgrade(u.requires);
    const card = document.createElement('div');
    card.className = `upgrade-card ${owned ? 'owned' : ''}`;
    card.innerHTML = `
      <div class="card-top">
        <div class="card-title-group">
          <div class="card-emoji cat-commercial">${u.icon}</div>
          <div>
            <div class="card-name">${u.name}</div>
            <div class="card-meta"><span class="tag-cat">${u.category}</span></div>
          </div>
        </div>
        ${owned ? '<span class="owned-tag">OWNED</span>' : `<span class="cost-label tabular-nums">${formatMoney(u.cost)}</span>`}
      </div>
      <div class="card-synergy-hint">${u.effectText}</div>
      ${owned ? '' : `
        <div class="card-footer">
          <span class="muted" style="font-size:10px">${reqMet ? '' : `Requires previous tier`}</span>
          <button class="btn btn-cyan btn-sm" data-upgrade-btn="${u.id}" ${engine.canBuyUpgrade(u.id) ? '' : 'disabled'}>Purchase</button>
        </div>
      `}
    `;
    const btn = card.querySelector('button');
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const res = engine.buyUpgrade(u.id);
        if (!res.ok) showToast(res.reason, 'danger');
      });
    }
    list.appendChild(card);
  }
}

function renderEmpireTab() {
  const s = engine.state;
  const eco = engine.economy;
  const nextStar = STAR_MILESTONES.find((m) => m.stars === s.stars + 1);

  if (nextStar) {
    const fPct = Math.min(100, (s.floors.length / nextStar.floors) * 100);
    const iPct = Math.min(100, (eco.incomePerSec / Math.max(1, eco.activeBuffMult) / nextStar.income) * 100);
    $('empire-stars').innerHTML = `
      <div class="section-heading"><span>Star Rating</span><span>★${s.stars} → ★${nextStar.stars}</span></div>
      <div class="checklist-row ${s.floors.length >= nextStar.floors ? 'done' : ''}">
        <span>Floors</span><span class="tabular-nums">${s.floors.length} / ${nextStar.floors}</span>
      </div>
      <div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${fPct}%"></div></div>
      <div class="checklist-row ${iPct >= 100 ? 'done' : ''}">
        <span>Base Income/s</span><span class="tabular-nums">${formatMoney(eco.incomePerSec / Math.max(1, eco.activeBuffMult))} / ${formatMoney(nextStar.income)}</span>
      </div>
      <div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${iPct}%"></div></div>
      <div class="card-synergy-hint">Reward: ${nextStar.reward}</div>
    `;
  } else {
    $('empire-stars').innerHTML = `
      <div class="section-heading"><span>Star Rating</span><span>★5 MAX</span></div>
      <div class="card-synergy-hint accent-gold">Your skyscraper has achieved global Apex Monument status (2.10× multiplier)!</div>
    `;
  }

  const prev = engine.getPrestigePreview();
  $('empire-prestige').innerHTML = `
    <div class="section-heading"><span>Cities & Prestige</span><span>${s.blueprints} BP</span></div>
    <div class="card-synergy-hint">Each Blueprint adds <strong>+25% permanent income</strong>. Prestige resets your floors & cash (keep Blueprints & Achievements).</div>
    <div class="city-pill-grid">
      ${CITIES.map((c, idx) => `
        <div class="city-pill ${idx === s.cityIndex ? 'active' : ''} ${s.blueprints >= c.reqBlueprints ? 'unlocked' : ''}">
          <strong>${c.name}</strong>
          <div class="muted">${c.mult}× · ${c.reqBlueprints === 0 ? 'Starter' : `${c.reqBlueprints} BP`}</div>
        </div>
      `).join('')}
    </div>
    <button id="btn-prestige" class="btn btn-gold btn-block" ${prev.canPrestige ? '' : 'disabled'}>
      ${prev.canPrestige
        ? `Prestige (+${prev.bpGain} BP${prev.movesToNewCity ? ` → ${prev.nextCity.name}` : ''})`
        : `Earn $250K run total to Prestige (${formatMoney(s.runEarned)})`}
    </button>
  `;
  $('btn-prestige')?.addEventListener('click', () => {
    if (confirm(`Prestige now to earn +${prev.bpGain} Blueprints and start in ${prev.nextCity.name}?`)) {
      engine.prestigeToNextCity();
    }
  });

  $('empire-stats').innerHTML = `
    <div class="section-heading"><span>Empire Stats</span></div>
    <div class="stat-grid">
      <div class="stat-row"><span>Lifetime Earned</span><strong>${formatMoney(s.lifetimeEarned)}</strong></div>
      <div class="stat-row"><span>Floors Built</span><strong>${s.stats.floorsBuilt}</strong></div>
      <div class="stat-row"><span>VIPs Collected</span><strong>${s.stats.vipsCollected}</strong></div>
      <div class="stat-row"><span>Events Handled</span><strong>${s.stats.eventsResolved}</strong></div>
    </div>
  `;

  $('empire-achievements').innerHTML = `
    <div class="section-heading"><span>Achievements</span><span>${s.unlockedAchievements.length}/${ACHIEVEMENTS.length}</span></div>
    <div class="ach-grid">
      ${ACHIEVEMENTS.map((a) => {
        const done = s.unlockedAchievements.includes(a.id);
        return `
          <div class="ach-item ${done ? 'done' : ''}">
            <span class="ach-icon">${done ? a.icon : '🔒'}</span>
            <div>
              <div class="ach-title">${a.title} (+${Math.round(a.bonus * 100)}%)</div>
              <div class="ach-desc">${a.desc}</div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderUILists() {
  renderBuildList();
  renderUpgradesList();
  renderEmpireTab();
  updateHUD();
}

function updateInspector() {
  const panel = $('floor-inspector');
  if (inspectedFloorNum === null || inspectedFloorNum > engine.state.floors.length) {
    panel.classList.add('hidden');
    return;
  }
  const floor = engine.state.floors[inspectedFloorNum - 1];
  const def = FLOOR_MAP[floor.typeId];
  const detail = engine.economy.floorDetails.get(inspectedFloorNum);
  if (!def || !detail) {
    panel.classList.add('hidden');
    return;
  }

  $('insp-icon').textContent = def.icon;
  $('insp-floor-tag').textContent = `FLOOR #${inspectedFloorNum}`;
  $('insp-name').textContent = def.name;
  $('insp-level').textContent = `Lv.${floor.level}`;
  $('insp-income').textContent = formatRate(detail.finalIncome);
  $('insp-tenants').textContent = detail.tenants;

  const upgCost = engine.getUpgradeFloorCost(inspectedFloorNum);
  $('insp-upgrade-cost').textContent = formatMoney(upgCost);
  $('insp-upgrade').disabled = engine.state.cash < upgCost;

  const refund = Math.round((floor.invested || floor.paidCost) * 0.6);
  $('insp-demolish').textContent = `Demolish (+${formatMoney(refund)})`;
  $('insp-move-up').disabled = inspectedFloorNum >= engine.state.floors.length;
  $('insp-move-down').disabled = inspectedFloorNum <= 1;

  $('insp-breakdown').innerHTML = `
    <div class="insp-breakdown-row"><span>Base × Level</span><span>${formatMoney(detail.baseAtLevel)}/s</span></div>
    <div class="insp-breakdown-row"><span>Synergy Bonus</span><span class="accent-emerald">+${Math.round(detail.synBonus * 100)}%</span></div>
    <div class="insp-breakdown-row"><span>Lift Efficiency</span><span class="accent-cyan">${Math.round(engine.economy.elevatorEfficiency * 100)}%</span></div>
  `;

  $('insp-synergies').innerHTML = detail.badges.length
    ? detail.badges.map((b) => `<span class="syn-badge">✨ ${b.label} +${b.pct}%</span>`).join('')
    : '<span class="muted" style="font-size:11px">No active synergies yet — pair with adjacent floors!</span>';

  panel.classList.remove('hidden');
}

function openEventModal(ev) {
  $('event-icon').textContent = ev.icon;
  $('event-title').textContent = ev.title;
  $('event-desc').textContent = ev.desc;
  const box = $('event-choices');
  box.innerHTML = '';
  ev.choices.forEach((c, idx) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.innerHTML = `<div class="choice-title">${c.label}</div><div class="choice-effect">${c.effect}</div>`;
    btn.addEventListener('click', () => {
      engine.resolveEvent(idx);
      $('modal-event').classList.add('hidden');
    });
    box.appendChild(btn);
  });
  $('modal-event').classList.remove('hidden');
}

// Wire Static UI Controls
document.querySelectorAll('.panel-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    activeTab = tab.dataset.tab;
    document.querySelectorAll('.panel-tab').forEach((t) => {
      const on = t.dataset.tab === activeTab;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.tab-content').forEach((c) => {
      c.classList.toggle('active', c.id === `tab-${activeTab}`);
    });
    if (activeTab === 'empire') renderEmpireTab();
    if (activeTab === 'upgrades') renderUpgradesList();
  });
});

document.querySelectorAll('.cat-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    selectedCategory = pill.dataset.cat;
    document.querySelectorAll('.cat-pill').forEach((p) => p.classList.toggle('active', p === pill));
    renderBuildList();
  });
});

$('btn-build-selected').addEventListener('click', () => {
  const res = engine.buildFloor(selectedTypeId);
  if (!res.ok) showToast(res.reason, 'danger');
});

$('insp-close').addEventListener('click', () => {
  inspectedFloorNum = null;
  renderer.setSelectedFloor(null);
  $('floor-inspector').classList.add('hidden');
});

$('insp-upgrade').addEventListener('click', () => {
  if (inspectedFloorNum !== null) {
    const res = engine.upgradeFloor(inspectedFloorNum);
    if (!res.ok) showToast(res.reason, 'danger');
  }
});

$('insp-move-up').addEventListener('click', () => {
  if (inspectedFloorNum !== null) engine.moveFloor(inspectedFloorNum, 1);
});

$('insp-move-down').addEventListener('click', () => {
  if (inspectedFloorNum !== null) engine.moveFloor(inspectedFloorNum, -1);
});

$('contract-pill').addEventListener('click', () => {
  const res = engine.claimContract();
  if (!res.ok) showToast(res.reason, 'cyan');
});

$('btn-changelog').addEventListener('click', () => {
  $('changelog-list').innerHTML = CHANGELOG_V1_1.map((item) => `
    <div class="changelog-item">
      <div class="changelog-item-icon">${item.icon}</div>
      <div>
        <strong>${item.title}</strong>
        <span>${item.desc}</span>
      </div>
    </div>
  `).join('');
  $('modal-changelog').classList.remove('hidden');
});
$('btn-close-changelog').addEventListener('click', () => $('modal-changelog').classList.add('hidden'));
$('btn-changelog-ok').addEventListener('click', () => $('modal-changelog').classList.add('hidden'));

$('insp-collect').addEventListener('click', () => {
  if (inspectedFloorNum !== null) engine.clickFloor(inspectedFloorNum);
});

$('insp-demolish').addEventListener('click', () => {
  if (inspectedFloorNum !== null && confirm(`Demolish Floor #${inspectedFloorNum} for a 60% cash refund?`)) {
    engine.demolishFloor(inspectedFloorNum);
  }
});

$('cam-top').addEventListener('click', () => renderer.focusTop());
$('cam-fit').addEventListener('click', () => renderer.fitTower());
$('cam-lobby').addEventListener('click', () => renderer.focusLobby());
$('cam-zoom-in').addEventListener('click', () => renderer.zoomBy(1.2));
$('cam-zoom-out').addEventListener('click', () => renderer.zoomBy(0.83));

$('btn-mute').addEventListener('click', () => {
  const muted = audio.toggleMute();
  $('btn-mute').textContent = muted ? '🔇' : '🔊';
});

$('btn-save-now').addEventListener('click', () => {
  engine.save();
  showToast('💾 Game saved locally.', 'emerald');
});

$('btn-guide').addEventListener('click', () => $('modal-guide').classList.remove('hidden'));
$('btn-close-guide').addEventListener('click', () => $('modal-guide').classList.add('hidden'));
$('btn-guide-ok').addEventListener('click', () => $('modal-guide').classList.add('hidden'));
$('btn-claim-offline').addEventListener('click', () => $('modal-offline').classList.add('hidden'));

$('btn-export-save').addEventListener('click', () => {
  const blob = new Blob([engine.exportSave()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `apex-tower-save.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Save exported.', 'cyan');
});

$('btn-import-save').addEventListener('click', () => $('import-file-input').click());
$('import-file-input').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const res = engine.importSave(String(reader.result));
    if (res.loaded) {
      showToast('Save imported successfully!', 'emerald');
      renderer.fitTower();
      renderUILists();
    } else {
      showToast('Failed to import save JSON.', 'danger');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

$('btn-reset-save').addEventListener('click', () => {
  if (confirm('Reset your entire skyscraper empire and Blueprints? This cannot be undone.')) {
    engine.resetSave();
    inspectedFloorNum = null;
    renderer.setSelectedFloor(null);
    $('floor-inspector').classList.add('hidden');
    renderer.focusLobby();
    renderUILists();
    showToast('Tower reset to ground zero.', 'gold');
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === '1') document.querySelector('[data-tab="build"]')?.click();
  else if (k === '2') document.querySelector('[data-tab="upgrades"]')?.click();
  else if (k === '3') document.querySelector('[data-tab="empire"]')?.click();
  else if (k === 't') renderer.focusTop();
  else if (k === 'f') renderer.fitTower();
  else if (k === 'l') renderer.focusLobby();
  else if (k === 'm') $('btn-mute').click();
  else if (k === 'b') $('btn-build-selected').click();
  else if (k === 'escape') {
    $('modal-guide').classList.add('hidden');
    inspectedFloorNum = null;
    renderer.setSelectedFloor(null);
    $('floor-inspector').classList.add('hidden');
  }
});

// Boot
const loadResult = engine.load();
if (loadResult.loaded && loadResult.offlineEarned > 0) {
  const mins = Math.max(1, Math.round(loadResult.awaySeconds / 60));
  $('offline-desc').textContent = `While you were away for ${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`}, your tenants kept paying rent at 50% offline efficiency.`;
  $('offline-amount').textContent = `+${formatMoney(loadResult.offlineEarned)}`;
  $('modal-offline').classList.remove('hidden');
}

renderUILists();
if (engine.state.floors.length >= 4) renderer.fitTower();
else renderer.focusLobby();

// Main loop
let lastTs = performance.now();
let hudAccum = 0;
let empireAccum = 0;

function loop(ts) {
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;

  engine.update(dt);
  renderer.update(dt);
  renderer.render();

  hudAccum += dt;
  if (hudAccum >= 0.1) {
    hudAccum = 0;
    updateHUD();
  }

  empireAccum += dt;
  if (empireAccum >= 1.5 && activeTab === 'empire') {
    empireAccum = 0;
    renderEmpireTab();
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
