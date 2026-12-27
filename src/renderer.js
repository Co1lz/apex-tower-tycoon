import { FLOOR_MAP, CITIES, formatMoney } from './config.js';

const FLOOR_H = 66;
const LOBBY_H = 88;
const TOWER_W = 336;
const SHAFT_W = 14;

export class TowerRenderer {
  constructor(canvas, engine, handlers = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.handlers = handlers;

    this.width = 800;
    this.height = 600;
    this.dpr = 1;

    // Camera state (world coordinates: y=0 is ground line, negative y is UP)
    this.camX = 0;
    this.camY = -140;
    this.zoom = 1.0;
    this.targetCamX = 0;
    this.targetCamY = -140;
    this.targetZoom = 1.0;

    // Input state
    this.dragging = false;
    this.dragMoved = false;
    this.lastPointer = { x: 0, y: 0 };
    this.hoveredFloor = null;
    this.selectedFloor = null;

    // Visual actors
    this.time = 0;
    this.stars = Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.65,
      r: 0.7 + Math.random() * 1.6,
      tw: Math.random() * Math.PI * 2,
    }));
    this.clouds = Array.from({ length: 7 }, (_, i) => ({
      x: (i / 7) * 1.2 - 0.1,
      y: 0.08 + Math.random() * 0.32,
      w: 110 + Math.random() * 120,
      speed: 0.004 + Math.random() * 0.008,
    }));
    this.rain = Array.from({ length: 85 }, () => ({
      x: Math.random(),
      y: Math.random(),
      l: 10 + Math.random() * 14,
      s: 0.55 + Math.random() * 0.5,
    }));
    this.cars = Array.from({ length: 7 }, (_, i) => ({
      x: -550 + i * 190,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 45 + Math.random() * 45,
      color: ['#f5c451', '#38e8ff', '#f43f5e', '#e2e8f0', '#34d399', '#a78bfa'][i % 6],
    }));
    this.elevators = Array.from({ length: 4 }, (_, i) => ({
      y: 0,
      targetY: 0,
      dir: 1,
      wait: i * 0.7,
    }));
    this.walkers = Array.from({ length: 14 }, (_, i) => ({
      floorNum: 0,
      x: -TOWER_W / 2 + 24 + Math.random() * (TOWER_W - 48),
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: 18 + Math.random() * 18,
      color: ['#f8fafc', '#fde047', '#7dd3fc', '#fda4af', '#6ee7b7'][i % 5],
    }));
    this.skyline = this._genSkyline();
    this.popups = [];
    this.particles = [];
    this.buildFlashes = new Map();
    this.vipHitboxes = [];

    this._bindEvents();
    this.resize();
  }

  _genSkyline() {
    const back = [];
    for (let x = -900; x <= 900; x += 58) {
      back.push({
        x,
        w: 42 + ((Math.abs(x * 13) % 28)),
        h: 110 + ((Math.abs(x * 29) % 210)),
        litSeed: Math.abs(x * 7) % 100,
      });
    }
    return back;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(200, Math.floor(rect.width));
    this.height = Math.max(200, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  worldToScreen(wx, wy) {
    return {
      x: this.width * 0.5 + (wx - this.camX) * this.zoom,
      y: this.height * 0.72 + (wy - this.camY) * this.zoom,
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.width * 0.5) / this.zoom + this.camX,
      y: (sy - this.height * 0.72) / this.zoom + this.camY,
    };
  }

  getFloorY(floorNum) {
    if (floorNum <= 0) return -LOBBY_H;
    return -LOBBY_H - floorNum * FLOOR_H;
  }

  focusLobby() {
    this.targetCamX = 0;
    this.targetCamY = -75;
    this.targetZoom = Math.min(1.15, Math.max(0.85, this.width / 560));
  }

  focusTop() {
    const n = this.engine.state.floors.length;
    const topY = this.getFloorY(n) - 40;
    this.targetCamX = 0;
    this.targetCamY = topY + 120;
    this.targetZoom = Math.min(1.12, Math.max(0.82, this.width / 560));
  }

  fitTower() {
    const n = this.engine.state.floors.length;
    const towerH = LOBBY_H + (n + 1.5) * FLOOR_H + 80;
    const desiredZ = Math.min(1.15, Math.max(0.28, (this.height * 0.78) / towerH));
    this.targetZoom = desiredZ;
    this.targetCamX = 0;
    this.targetCamY = -towerH * 0.34;
  }

  zoomBy(factor) {
    this.targetZoom = Math.min(1.75, Math.max(0.26, this.targetZoom * factor));
  }

  setSelectedFloor(floorNum) {
    this.selectedFloor = floorNum;
  }

  spawnPopup(floorNum, text, color = '#ffe082', worldXOffset = 0) {
    const y = floorNum === 'vip' ? -LOBBY_H - Math.max(1, this.engine.state.floors.length) * FLOOR_H * 0.65 : this.getFloorY(floorNum) + FLOOR_H * 0.4;
    this.popups.push({
      x: (Math.random() - 0.5) * 60 + worldXOffset,
      y,
      text,
      color,
      life: 1.3,
      maxLife: 1.3,
    });
  }

  triggerBuildBurst(floorNum, color = '#f5c451') {
    const y = this.getFloorY(floorNum) + FLOOR_H * 0.5;
    this.buildFlashes.set(floorNum, 1.0);
    for (let i = 0; i < 24; i++) {
      this.particles.push({
        x: (Math.random() - 0.5) * TOWER_W,
        y: y + (Math.random() - 0.5) * FLOOR_H * 0.6,
        vx: (Math.random() - 0.5) * 140,
        vy: -30 - Math.random() * 110,
        r: 2 + Math.random() * 3.5,
        color: i % 2 === 0 ? color : '#ffe082',
        life: 0.75 + Math.random() * 0.45,
        maxLife: 1.2,
      });
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastPointer = { x: e.offsetX, y: e.offsetY };
      this.canvas.setPointerCapture(e.pointerId);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const sx = e.offsetX;
      const sy = e.offsetY;
      if (this.dragging) {
        const dx = sx - this.lastPointer.x;
        const dy = sy - this.lastPointer.y;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        this.targetCamX -= dx / this.zoom;
        this.targetCamY -= dy / this.zoom;
        this.camX = this.targetCamX;
        this.camY = this.targetCamY;
        this.lastPointer = { x: sx, y: sy };
      } else {
        this._updateHover(sx, sy);
      }
    });

    const endDrag = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!this.dragMoved) {
        this._handleClick(e.offsetX, e.offsetY);
      }
    };

    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.zoomBy(factor);
    }, { passive: false });
  }

  _updateHover(sx, sy) {
    const w = this.screenToWorld(sx, sy);
    let hover = null;

    // VIP hover check
    for (const hb of this.vipHitboxes) {
      if (Math.hypot(sx - hb.sx, sy - hb.sy) <= hb.r) {
        this.canvas.style.cursor = 'pointer';
        this.hoveredFloor = null;
        return;
      }
    }

    if (w.x >= -TOWER_W / 2 && w.x <= TOWER_W / 2) {
      const n = this.engine.state.floors.length;
      const slotTop = this.getFloorY(n + 1);
      if (w.y >= slotTop && w.y <= slotTop + FLOOR_H && n < this.engine.economy.floorCap) {
        hover = 'build_slot';
      } else if (w.y < -LOBBY_H && w.y >= this.getFloorY(n)) {
        const idx = Math.floor((-LOBBY_H - w.y) / FLOOR_H) + 1;
        if (idx >= 1 && idx <= n) hover = idx;
      }
    }

    this.hoveredFloor = hover;
    this.canvas.style.cursor = hover !== null ? 'pointer' : 'grab';
  }

  _handleClick(sx, sy) {
    // VIP hit check first (in screen coords)
    for (const hb of this.vipHitboxes) {
      if (Math.hypot(sx - hb.sx, sy - hb.sy) <= hb.r + 6) {
        this.handlers.onVipClick?.(hb.id, hb.x, hb.y);
        return;
      }
    }

    const w = this.screenToWorld(sx, sy);
    if (w.x >= -TOWER_W / 2 && w.x <= TOWER_W / 2) {
      const n = this.engine.state.floors.length;
      const slotTop = this.getFloorY(n + 1);
      if (w.y >= slotTop && w.y <= slotTop + FLOOR_H && n < this.engine.economy.floorCap) {
        this.handlers.onBuildSlotClick?.();
        return;
      }
      if (w.y < -LOBBY_H && w.y >= this.getFloorY(n)) {
        const floorNum = Math.floor((-LOBBY_H - w.y) / FLOOR_H) + 1;
        if (floorNum >= 1 && floorNum <= n) {
          this.handlers.onFloorClick?.(floorNum);
          return;
        }
      }
    }

    this.handlers.onEmptyClick?.();
  }

  update(dt) {
    this.time += dt;

    // Smooth camera lerp & bounds
    const maxUp = this.getFloorY(this.engine.state.floors.length + 2);
    this.targetCamX = Math.max(-420, Math.min(420, this.targetCamX));
    this.targetCamY = Math.max(maxUp, Math.min(130, this.targetCamY));
    const lerp = Math.min(1, dt * 8);
    this.camX += (this.targetCamX - this.camX) * lerp;
    this.camY += (this.targetCamY - this.camY) * lerp;
    this.zoom += (this.targetZoom - this.zoom) * lerp;

    // Update cars
    for (const car of this.cars) {
      car.x += car.dir * car.speed * dt;
      if (car.x > 700) car.x = -700;
      if (car.x < -700) car.x = 700;
    }

    // Update clouds
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.2) c.x = -0.25;
    }

    // Update elevators
    const nFloors = this.engine.state.floors.length;
    const shafts = this.engine.economy.shafts;
    const speed = 78 * this.engine.economy.cabSpeedMult * (this.engine.economy.overdriveActive ? 1.45 : 1);
    for (let i = 0; i < shafts; i++) {
      const el = this.elevators[i];
      if (nFloors === 0) {
        el.y = -24;
        continue;
      }
      if (el.wait > 0) {
        el.wait -= dt;
        continue;
      }
      const dy = el.targetY - el.y;
      if (Math.abs(dy) < 3) {
        el.y = el.targetY;
        el.wait = 0.5 + Math.random() * 1.1;
        const pickFloor = Math.floor(Math.random() * (nFloors + 1));
        el.targetY = pickFloor === 0 ? -24 : this.getFloorY(pickFloor) + FLOOR_H - 28;
      } else {
        el.y += Math.sign(dy) * Math.min(Math.abs(dy), speed * dt);
      }
    }

    // Update walkers
    for (const wk of this.walkers) {
      if (wk.floorNum > nFloors) wk.floorNum = 0;
      if (Math.random() < dt * 0.12 && nFloors > 0) {
        wk.floorNum = Math.floor(Math.random() * (nFloors + 1));
      }
      wk.x += wk.dir * wk.speed * dt;
      if (wk.x < -TOWER_W / 2 + 24) wk.dir = 1;
      if (wk.x > TOWER_W / 2 - 24) wk.dir = -1;
    }

    // Update particles & popups
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= 36 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }

    for (const [f, v] of this.buildFlashes.entries()) {
      const nv = v - dt * 2.2;
      if (nv <= 0) this.buildFlashes.delete(f);
      else this.buildFlashes.set(f, nv);
    }
  }

  render() {
    const ctx = this.ctx;
    const city = this.engine.getCurrentCity();
    const hour = this.engine.state.timeOfDay;
    const isNight = hour < 6.2 || hour > 19.5;
    const phaseIdx = hour < 6 ? 3 : hour < 10.5 ? 1 : hour < 17.5 ? 2 : 0;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Sky Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    skyGrad.addColorStop(0, city.skyTop[phaseIdx]);
    skyGrad.addColorStop(1, city.skyBot[phaseIdx]);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // 2. Stars at night / dawn
    if (isNight || city.id === 'ares_dome') {
      const starAlpha = isNight ? 0.85 : 0.3;
      for (const s of this.stars) {
        const a = starAlpha * (0.55 + 0.45 * Math.sin(this.time * 2.2 + s.tw));
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * this.width, s.y * this.height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Sun / Moon
    const arcT = (hour - 6) / 14;
    if (arcT >= 0 && arcT <= 1) {
      const sx = this.width * (0.12 + arcT * 0.76);
      const sy = this.height * (0.48 - Math.sin(arcT * Math.PI) * 0.35);
      const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, 65);
      g.addColorStop(0, 'rgba(255, 244, 200, 0.95)');
      g.addColorStop(0.35, 'rgba(245, 196, 81, 0.35)');
      g.addColorStop(1, 'rgba(245, 196, 81, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, 65, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const mx = this.width * 0.82;
      const my = this.height * 0.16;
      ctx.fillStyle = 'rgba(226, 238, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(mx, my, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. City Atmospheric Effects
    if (city.weather === 'aurora') {
      const ag = ctx.createLinearGradient(0, this.height * 0.05, this.width, this.height * 0.35);
      ag.addColorStop(0, 'rgba(52, 211, 153, 0)');
      ag.addColorStop(0.5, `rgba(52, 211, 153, ${(0.14 + 0.06 * Math.sin(this.time)).toFixed(2)})`);
      ag.addColorStop(1, 'rgba(56, 232, 255, 0)');
      ctx.fillStyle = ag;
      ctx.fillRect(0, this.height * 0.04, this.width, this.height * 0.36);
    } else if (city.weather === 'clouds') {
      ctx.fillStyle = isNight ? 'rgba(148, 163, 184, 0.07)' : 'rgba(255, 255, 255, 0.14)';
      for (const c of this.clouds) {
        const cx = c.x * this.width;
        const cy = c.y * this.height;
        ctx.beginPath();
        ctx.ellipse(cx, cy, c.w * 0.5, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Parallax Skyline
    const groundScreen = this.worldToScreen(0, 0).y;
    ctx.fillStyle = city.skylineColor;
    for (const b of this.skyline) {
      const bx = this.width * 0.5 + (b.x - this.camX * 0.25) * Math.max(0.55, Math.min(1.1, this.zoom));
      const bw = b.w;
      const bh = b.h;
      const by = Math.min(this.height, groundScreen) - bh + 20;
      ctx.fillRect(bx, by, bw, bh + 180);

      // tiny distant lit windows
      ctx.fillStyle = isNight ? 'rgba(245, 196, 81, 0.22)' : 'rgba(148, 163, 184, 0.12)';
      for (let wy = by + 10; wy < by + bh - 12; wy += 16) {
        for (let wx = bx + 6; wx < bx + bw - 8; wx += 11) {
          if (((wx * 3 + wy * 5 + b.litSeed) % 13) < 4) {
            ctx.fillRect(wx, wy, 4, 6);
          }
        }
      }
      ctx.fillStyle = city.skylineColor;
    }

    // WORLD SPACE TRANSFORM
    ctx.save();
    ctx.translate(this.width * 0.5, this.height * 0.72);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    this._drawGroundAndStreet(ctx, city, isNight);
    this._drawTowerBody(ctx, isNight);
    this._drawSynergyArcs(ctx);
    this._drawElevators(ctx);
    this._drawWalkers(ctx);
    this._drawBlueprintSlot(ctx);
    this._drawParticlesAndPopups(ctx);

    ctx.restore();

    // 6. VIPs (tracked for click hitboxes)
    this._drawVips(ctx);

    // 7. Rain / Dust overlay
    if (city.weather === 'neon_rain') {
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.25)';
      ctx.lineWidth = 1;
      for (const r of this.rain) {
        const rx = ((r.x + this.time * 0.08) % 1) * this.width;
        const ry = ((r.y + this.time * r.s) % 1) * this.height;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 3, ry + r.l);
        ctx.stroke();
      }
    } else if (city.weather === 'dust') {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.14)';
      for (const r of this.rain.slice(0, 40)) {
        const rx = ((r.x + this.time * 0.07) % 1) * this.width;
        const ry = r.y * this.height;
        ctx.fillRect(rx, ry, 2, 2);
      }
    }

    ctx.restore();
  }

  _drawGroundAndStreet(ctx, city, isNight) {
    // Ground plaza & deep earth
    ctx.fillStyle = '#0c111d';
    ctx.fillRect(-1400, 0, 2800, 380);

    // Sidewalk curb
    ctx.fillStyle = '#243047';
    ctx.fillRect(-1400, 0, 2800, 12);

    // Road asphalt
    ctx.fillStyle = '#111827';
    ctx.fillRect(-1400, 12, 2800, 44);
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([24, 20]);
    ctx.beginPath();
    ctx.moveTo(-1400, 34);
    ctx.lineTo(1400, 34);
    ctx.stroke();
    ctx.setLineDash([]);

    // Moving cars
    for (const car of this.cars) {
      const cy = car.dir > 0 ? 19 : 37;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(car.x - 16, cy, 32, 11, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,200,0.85)';
      if (car.dir > 0) {
        ctx.fillRect(car.x + 14, cy + 2, 3, 7);
      } else {
        ctx.fillRect(car.x - 17, cy + 2, 3, 7);
      }
    }

    // Streetlamps
    for (const lx of [-280, -205, 205, 280]) {
      ctx.fillStyle = '#475569';
      ctx.fillRect(lx - 2, -46, 4, 46);
      ctx.fillStyle = isNight ? '#ffe082' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(lx, -48, 5, 0, Math.PI * 2);
      ctx.fill();
      if (isNight) {
        const g = ctx.createRadialGradient(lx, -48, 2, lx, -36, 44);
        g.addColorStop(0, 'rgba(255, 224, 130, 0.35)');
        g.addColorStop(1, 'rgba(255, 224, 130, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, -36, 44, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Underground Metro Tunnel (when unlocked)
    if (this.engine.economy.hasMetro) {
      ctx.fillStyle = '#070b14';
      ctx.strokeStyle = city.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-TOWER_W / 2 - 20, 64, TOWER_W + 40, 38, 8);
      ctx.fill();
      ctx.stroke();

      // Animated metro train
      const trainX = ((this.time * 160) % (TOWER_W + 260)) - TOWER_W / 2 - 130;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-TOWER_W / 2 - 18, 66, TOWER_W + 36, 34);
      ctx.clip();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(trainX, 74, 88, 20, 5);
      ctx.fill();
      ctx.fillStyle = '#38e8ff';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(trainX + 8 + i * 19, 78, 12, 8);
      }
      ctx.restore();
    }
  }

  _drawTowerBody(ctx, isNight) {
    const floors = this.engine.state.floors;
    const x0 = -TOWER_W / 2;

    // Ground plaza foundation
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(x0 - 16, -6, TOWER_W + 32, 8);

    // Grand Lobby (Floor 0)
    const lobbyGrad = ctx.createLinearGradient(x0, -LOBBY_H, x0, 0);
    lobbyGrad.addColorStop(0, '#1e293b');
    lobbyGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = lobbyGrad;
    ctx.fillRect(x0, -LOBBY_H, TOWER_W, LOBBY_H);

    // Lobby chandeliers & gold columns
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(x0 + 8, -LOBBY_H, 6, LOBBY_H);
    ctx.fillRect(x0 + TOWER_W - 14, -LOBBY_H, 6, LOBBY_H);
    ctx.fillRect(x0, -LOBBY_H, TOWER_W, 5);

    // Chandelier glow
    const lg = ctx.createRadialGradient(0, -LOBBY_H + 22, 4, 0, -LOBBY_H + 22, 70);
    lg.addColorStop(0, 'rgba(255, 224, 130, 0.45)');
    lg.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(0, -LOBBY_H + 22, 70, 0, Math.PI * 2);
    ctx.fill();

    // Reception desk & glass revolving door
    ctx.fillStyle = '#334155';
    ctx.fillRect(-105, -24, 62, 18);
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(-105, -24, 62, 3);
    ctx.fillStyle = 'rgba(56, 232, 255, 0.25)';
    ctx.fillRect(-26, -42, 52, 42);
    ctx.strokeStyle = '#f5c451';
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, -42, 52, 42);

    // Sign
    ctx.fillStyle = '#ffe082';
    ctx.font = '700 10px Space Grotesk, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('APEX GRAND LOBBY', 0, -LOBBY_H + 18);

    // Each built floor
    for (let i = 0; i < floors.length; i++) {
      const floor = floors[i];
      const floorNum = i + 1;
      const def = FLOOR_MAP[floor.typeId];
      if (!def) continue;
      const y = this.getFloorY(floorNum);

      // Floor background
      ctx.fillStyle = isNight ? '#10182b' : '#172238';
      ctx.fillRect(x0, y, TOWER_W, FLOOR_H);

      // Soft colored interior glow
      ctx.fillStyle = `${def.color}${isNight ? '36' : '22'}`;
      ctx.fillRect(x0 + 4, y + 4, TOWER_W - 8, FLOOR_H - 8);

      // Detailed procedural interior artwork
      this._drawFloorInterior(ctx, def, x0, y, floorNum);

      // Floor slab & columns
      ctx.fillStyle = '#334155';
      ctx.fillRect(x0 - 3, y, TOWER_W + 6, 4);
      ctx.fillStyle = '#f5c451';
      ctx.fillRect(x0, y + 4, 4, FLOOR_H - 4);
      ctx.fillRect(x0 + TOWER_W - 4, y + 4, 4, FLOOR_H - 4);

      // Floor number pill (left side)
      ctx.fillStyle = 'rgba(7, 10, 18, 0.78)';
      ctx.fillRect(x0 + 7, y + 8, 28, 16);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 9px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`F${floorNum}`, x0 + 21, y + 19);

      // Level stars badge (right side)
      if (floor.level > 1) {
        ctx.fillStyle = 'rgba(245, 196, 81, 0.2)';
        ctx.fillRect(x0 + TOWER_W - 44, y + 8, 36, 16);
        ctx.fillStyle = '#ffe082';
        ctx.font = '700 9px Inter, sans-serif';
        ctx.fillText(`Lv.${floor.level}`, x0 + TOWER_W - 26, y + 19);
      }

      // Selection / Hover highlight
      if (this.selectedFloor === floorNum || this.hoveredFloor === floorNum) {
        ctx.strokeStyle = this.selectedFloor === floorNum ? '#f5c451' : '#38e8ff';
        ctx.lineWidth = this.selectedFloor === floorNum ? 3 : 2;
        ctx.strokeRect(x0 + 1, y + 1, TOWER_W - 2, FLOOR_H - 2);
      }

      // Build flash overlay
      const fl = this.buildFlashes.get(floorNum);
      if (fl) {
        ctx.fillStyle = `rgba(255, 224, 130, ${(fl * 0.45).toFixed(2)})`;
        ctx.fillRect(x0, y, TOWER_W, FLOOR_H);
      }
    }

    // Animated Neon Architectural Facade Strips (v1.1)
    if (this.engine.economy.hasNeonFacade && floors.length > 0) {
      const topY = this.getFloorY(floors.length);
      const totalH = -topY;
      const hue = (this.time * 40) % 360;
      const alpha = isNight ? 0.92 : 0.48;
      const neonColor = `hsla(${hue.toFixed(0)}, 92%, 66%, ${alpha})`;
      ctx.save();
      ctx.fillStyle = neonColor;
      ctx.shadowColor = neonColor;
      ctx.shadowBlur = isNight ? 18 : 8;
      ctx.fillRect(x0 - 2, topY, 4, totalH);
      ctx.fillRect(x0 + TOWER_W - 2, topY, 4, totalH);
      ctx.restore();
    }

    // Skyway Concourse Bridge (v1.1)
    if (this.engine.economy.hasSkyBridge && floors.length >= 3) {
      const by = this.getFloorY(3) + 18;
      ctx.save();
      ctx.fillStyle = 'rgba(56, 232, 255, 0.16)';
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 2;
      ctx.fillRect(x0 - 240, by, 240, 22);
      ctx.strokeRect(x0 - 240, by, 240, 22);
      // Moving commuter lights along skybridge
      for (let i = 0; i < 4; i++) {
        const lx = x0 - 240 + ((this.time * 60 + i * 62) % 236);
        ctx.fillStyle = '#ffe082';
        ctx.beginPath();
        ctx.arc(lx, by + 11, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Overdrive Rush Exterior Pulse (v1.1)
    if (this.engine.economy.overdriveActive && floors.length > 0) {
      const topY = this.getFloorY(floors.length);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 8);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 130, ${(0.55 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 4 + pulse * 2;
      ctx.shadowColor = '#38e8ff';
      ctx.shadowBlur = 18;
      ctx.strokeRect(x0 - 5, topY - 4, TOWER_W + 10, -topY + 6);
      ctx.restore();
    }

    // Spire Crown if owned
    if (this.engine.economy.hasSpire && floors.length > 0) {
      const topY = this.getFloorY(floors.length);
      ctx.fillStyle = '#f5c451';
      ctx.beginPath();
      ctx.moveTo(-64, topY);
      ctx.lineTo(0, topY - 46);
      ctx.lineTo(64, topY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, topY - 46);
      ctx.lineTo(0, topY - 125);
      ctx.stroke();
      ctx.fillStyle = this.time % 1.2 < 0.6 ? '#f87171' : '#ffe082';
      ctx.beginPath();
      ctx.arc(0, topY - 126, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawFloorInterior(ctx, def, x0, y, floorNum) {
    const t = this.time;
    const base = y + FLOOR_H - 6;

    // Back window mullions
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let wx = x0 + 48; wx < x0 + TOWER_W - 30; wx += 48) {
      ctx.beginPath();
      ctx.moveTo(wx, y + 4);
      ctx.lineTo(wx, base);
      ctx.stroke();
    }

    switch (def.id) {
      case 'coffee_bar':
        // Espresso counter + warm hanging lamps + steam
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x0 + 46, base - 20, 96, 20);
        ctx.fillRect(x0 + 210, base - 16, 86, 16);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(x0 + 46, base - 23, 96, 3);
        for (let i = 0; i < 3; i++) {
          const sx = x0 + 70 + i * 24;
          const sy = base - 30 - ((t * 16 + i * 9) % 18);
          ctx.fillStyle = `rgba(255,255,255,${(0.35 - ((t * 16 + i * 9) % 18) / 55).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'indie_studio':
        // Desks with glowing monitors
        for (const dx of [46, 102, 210, 262]) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x0 + dx, base - 16, 38, 16);
          ctx.fillStyle = '#38e8ff';
          ctx.fillRect(x0 + dx + 8, base - 28, 22, 11);
        }
        break;
      case 'boutique_retail':
        // Display racks & neon sign
        for (const dx of [50, 98, 216, 264]) {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
          ctx.fillRect(x0 + dx, base - 32, 34, 32);
          ctx.fillStyle = '#f472b6';
          ctx.fillRect(x0 + dx + 8, base - 22, 18, 16);
        }
        break;
      case 'bistro':
        // Candlelit tables & wine shelf
        ctx.fillStyle = '#881337';
        ctx.fillRect(x0 + 44, base - 20, 92, 20);
        for (const tx of [214, 258, 294]) {
          ctx.fillStyle = '#475569';
          ctx.fillRect(x0 + tx - 10, base - 16, 20, 16);
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(x0 + tx, base - 20, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'fintech_floor':
        // Animated ticker strip
        ctx.fillStyle = '#06202e';
        ctx.fillRect(x0 + 38, y + 10, TOWER_W - 76, 14);
        ctx.fillStyle = Math.sin(t * 2 + floorNum) > 0 ? '#34d399' : '#38e8ff';
        const tickerX = ((t * 42) % 180);
        ctx.font = '700 9px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('▲ APX +4.2%  ▲ QTM +9.1%  ▲ SKY +2.8%', x0 + 46 + (tickerX % 28), y + 20);
        for (const dx of [46, 100, 214, 266]) {
          ctx.fillStyle = '#0ea5e9';
          ctx.fillRect(x0 + dx, base - 24, 34, 14);
        }
        break;
      case 'sky_garden':
        // Lush foliage & glowing fireflies
        for (let i = 0; i < 6; i++) {
          const gx = x0 + 44 + i * 44;
          if (Math.abs(gx - 0) < 34) continue;
          ctx.fillStyle = '#059669';
          ctx.beginPath();
          ctx.arc(gx, base - 16, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.arc(gx - 6, base - 24, 11, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let i = 0; i < 6; i++) {
          const fx = x0 + 50 + ((i * 53 + Math.sin(t * 1.5 + i) * 14));
          const fy = y + 18 + Math.cos(t * 2 + i) * 12;
          ctx.fillStyle = '#a7f3d0';
          ctx.beginPath();
          ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'holo_arcade':
        // Neon cabinets & holo pulse
        for (let i = 0; i < 5; i++) {
          const ax = x0 + 46 + i * 54;
          if (ax > -32 && ax < 22) continue;
          ctx.fillStyle = i % 2 === 0 ? '#a855f7' : '#ec4899';
          ctx.fillRect(ax, base - 30, 20, 30);
          ctx.fillStyle = '#38e8ff';
          ctx.fillRect(ax + 3, base - 26, 14, 9);
        }
        break;
      case 'quantum_vault':
        // Blinking server racks
        for (let i = 0; i < 6; i++) {
          const rx = x0 + 44 + i * 44;
          if (rx > -36 && rx < 20) continue;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(rx, base - 42, 22, 42);
          for (let r = 0; r < 5; r++) {
            const on = Math.sin(t * 6 + i * 1.7 + r) > -0.1;
            ctx.fillStyle = on ? '#5eead4' : '#134e4a';
            ctx.fillRect(rx + 4, base - 38 + r * 7, 14, 3);
          }
        }
        break;
      case 'skyline_club': {
        // Sweeping magenta/cyan laser beams + pulsing dancefloor lights + DJ booth
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0 + 6, y + 4, TOWER_W - 12, FLOOR_H - 10);
        ctx.clip();
        for (let i = 0; i < 4; i++) {
          const originX = x0 + 48 + i * 82;
          const angle = Math.sin(t * (2.4 + i * 0.4) + i) * 0.65;
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(244, 114, 182, 0.35)' : 'rgba(56, 232, 255, 0.32)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(originX, y + 6);
          ctx.lineTo(originX + Math.sin(angle) * 70, base);
          ctx.stroke();
        }
        ctx.restore();
        // DJ booth
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(-38, base - 20, 76, 20);
        ctx.fillStyle = '#f472b6';
        ctx.fillRect(-34, base - 22, 68, 3);
        // Dancefloor tiles
        for (let i = 0; i < 8; i++) {
          const tx = x0 + 36 + i * 33;
          const lit = Math.sin(t * 6 + i * 1.3) > 0;
          ctx.fillStyle = lit ? (i % 2 === 0 ? '#f472b6' : '#38e8ff') : '#312e81';
          ctx.fillRect(tx, base - 6, 26, 6);
        }
        break;
      }
      case 'ai_core': {
        // Glowing neural constellation nodes + central holographic orb
        const nodes = [
          [x0 + 62, y + 26], [x0 + 106, y + 44], [x0 + 140, y + 24],
          [x0 + 210, y + 28], [x0 + 252, y + 46], [x0 + 288, y + 24],
        ];
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.35)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < nodes.length - 1; i++) {
          if (i === 2) continue;
          ctx.beginPath();
          ctx.moveTo(nodes[i][0], nodes[i][1]);
          ctx.lineTo(nodes[i + 1][0], nodes[i + 1][1]);
          ctx.stroke();
        }
        for (let i = 0; i < nodes.length; i++) {
          const p = 2.8 + Math.sin(t * 4 + i * 1.1) * 1.2;
          ctx.fillStyle = i % 2 === 0 ? '#38e8ff' : '#a78bfa';
          ctx.beginPath();
          ctx.arc(nodes[i][0], nodes[i][1], p, 0, Math.PI * 2);
          ctx.fill();
        }
        // Central holographic orb
        const orbR = 12 + Math.sin(t * 3.5) * 2;
        const g = ctx.createRadialGradient(0, y + 38, 2, 0, y + 38, orbR * 1.8);
        g.addColorStop(0, 'rgba(56, 232, 255, 0.9)');
        g.addColorStop(0.5, 'rgba(99, 102, 241, 0.45)');
        g.addColorStop(1, 'rgba(99, 102, 241, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, y + 38, orbR * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7ef2ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, y + 38, orbR, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'sky_spa':
        // Glowing infinity pool water
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(x0 + 38, base - 16, TOWER_W - 76, 16);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let px = x0 + 42; px < x0 + TOWER_W - 42; px += 12) {
          ctx.moveTo(px, base - 13 + Math.sin(t * 3 + px * 0.1) * 1.8);
          ctx.lineTo(px + 8, base - 13 + Math.sin(t * 3 + px * 0.1 + 1) * 1.8);
        }
        ctx.stroke();
        break;
      case 'exec_boardroom':
        // Gold-trimmed conference table
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x0 + 52, base - 18, 92, 18);
        ctx.fillRect(x0 + 206, base - 18, 92, 18);
        ctx.fillStyle = '#f5c451';
        ctx.fillRect(x0 + 52, base - 20, 92, 2.5);
        ctx.fillRect(x0 + 206, base - 20, 92, 2.5);
        break;
      case 'penthouse':
        // Luxury gold chandelier & skyline sofas
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(x0 + 96, y + 18, 6, 0, Math.PI * 2);
        ctx.arc(x0 + 244, y + 18, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(x0 + 52, base - 18, 86, 18);
        ctx.fillRect(x0 + 210, base - 18, 86, 18);
        break;
      case 'skydeck_helipad':
        // Helipad deck with H & rotating radar
        ctx.fillStyle = '#f5c451';
        ctx.font = '800 18px Space Grotesk, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('H', x0 + 92, base - 14);
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x0 + 92, base - 20, 18, 0, Math.PI * 2);
        ctx.stroke();
        // Radar dish
        const ang = t * 1.8;
        ctx.beginPath();
        ctx.moveTo(x0 + 258, base - 20);
        ctx.lineTo(x0 + 258 + Math.cos(ang) * 18, base - 20 + Math.sin(ang) * 10);
        ctx.stroke();
        break;
    }

    // Center floor title watermark
    ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.font = '600 9px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${def.icon} ${def.name.toUpperCase()}`, 0, y + 18);
  }

  _drawSynergyArcs(ctx) {
    const links = this.engine.economy.synergyLinks;
    if (!links.length) return;
    const xRight = TOWER_W / 2 + 8;
    const pulse = 0.55 + 0.45 * Math.sin(this.time * 4);

    for (const l of links) {
      const y1 = this.getFloorY(l.fromFloor) + FLOOR_H * 0.5;
      const y2 = this.getFloorY(l.toFloor) + FLOOR_H * 0.5;
      const midY = (y1 + y2) * 0.5;
      const bulge = 20 + Math.abs(l.fromFloor - l.toFloor) * 9;
      const cpX = xRight + bulge;
      const apexX = xRight + bulge * 0.5;

      ctx.strokeStyle = `rgba(52, 211, 153, ${(0.35 + pulse * 0.5).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(xRight, y1);
      ctx.quadraticCurveTo(cpX, midY, xRight, y2);
      ctx.stroke();

      // Percentage badge at arc apex (v1.1)
      if (l.bonusPct) {
        ctx.fillStyle = 'rgba(6, 28, 22, 0.92)';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(apexX - 15, midY - 8, 30, 16, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#6ee7b7';
        ctx.font = '700 8.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`+${l.bonusPct}%`, apexX, midY + 0.5);
        ctx.textBaseline = 'alphabetic';
      }
    }
  }

  _drawElevators(ctx) {
    const nFloors = this.engine.state.floors.length;
    const topY = nFloors > 0 ? this.getFloorY(nFloors) : -LOBBY_H;
    const totalH = -topY;
    const shafts = this.engine.economy.shafts;
    const startX = -((shafts - 1) * (SHAFT_W + 4)) / 2 - SHAFT_W / 2;

    for (let i = 0; i < shafts; i++) {
      const sx = startX + i * (SHAFT_W + 4);
      ctx.fillStyle = 'rgba(7, 10, 18, 0.72)';
      ctx.fillRect(sx, topY, SHAFT_W, totalH);
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, topY, SHAFT_W, totalH);

      // Cab (Panoramic Gold Cabs upgrade v1.1)
      const cabY = this.elevators[i].y;
      if (this.engine.economy.hasGoldCabs) {
        const tg = ctx.createLinearGradient(sx, cabY - 26, sx, cabY + 26);
        tg.addColorStop(0, 'rgba(245, 196, 81, 0)');
        tg.addColorStop(0.5, 'rgba(245, 196, 81, 0.32)');
        tg.addColorStop(1, 'rgba(245, 196, 81, 0)');
        ctx.fillStyle = tg;
        ctx.fillRect(sx + 3, cabY - 26, SHAFT_W - 6, 74);
        ctx.fillStyle = '#f5c451';
        ctx.fillRect(sx + 2, cabY, SHAFT_W - 4, 22);
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(sx + 3.5, cabY + 4, SHAFT_W - 7, 10);
      } else {
        ctx.fillStyle = '#38e8ff';
        ctx.fillRect(sx + 2, cabY, SHAFT_W - 4, 22);
        ctx.fillStyle = '#ffe082';
        ctx.fillRect(sx + 3.5, cabY + 4, SHAFT_W - 7, 10);
      }
    }
  }

  _drawWalkers(ctx) {
    const nFloors = this.engine.state.floors.length;
    const count = Math.min(this.walkers.length, 4 + nFloors * 2);
    for (let i = 0; i < count; i++) {
      const w = this.walkers[i];
      if (w.floorNum > nFloors) continue;
      const baseY = w.floorNum === 0 ? -4 : this.getFloorY(w.floorNum) + FLOOR_H - 6;
      const bob = Math.abs(Math.sin(this.time * 8 + i)) * 2;
      ctx.fillStyle = w.color;
      ctx.fillRect(w.x - 2, baseY - 12 - bob, 4, 9);
      ctx.beginPath();
      ctx.arc(w.x, baseY - 15 - bob, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawBlueprintSlot(ctx) {
    const n = this.engine.state.floors.length;
    if (n >= this.engine.economy.floorCap) return;
    const y = this.getFloorY(n + 1);
    const x0 = -TOWER_W / 2;
    const hovered = this.hoveredFloor === 'build_slot';
    const pulse = 0.55 + 0.45 * Math.sin(this.time * 3);

    ctx.save();
    ctx.fillStyle = hovered ? 'rgba(56, 232, 255, 0.2)' : `rgba(56, 232, 255, ${(0.07 + pulse * 0.06).toFixed(2)})`;
    ctx.strokeStyle = hovered ? '#f5c451' : 'rgba(56, 232, 255, 0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.fillRect(x0, y, TOWER_W, FLOOR_H);
    ctx.strokeRect(x0, y, TOWER_W, FLOOR_H);
    ctx.setLineDash([]);

    ctx.fillStyle = hovered ? '#ffe082' : '#7ef2ff';
    ctx.font = '700 13px Space Grotesk, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`+ BUILD FLOOR #${n + 1}`, 0, y + FLOOR_H * 0.55);
    ctx.restore();
  }

  _drawParticlesAndPopups(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = '800 14px Space Grotesk, sans-serif';
    ctx.textAlign = 'center';
    for (const pop of this.popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  _drawVips(ctx) {
    this.vipHitboxes = [];
    for (const v of this.engine.vips) {
      const t = v.dir > 0 ? v.progress : 1 - v.progress;
      const sx = -40 + t * (this.width + 80);
      const sy = v.kind === 'heli'
        ? 85 + Math.sin(this.time * 3.5) * 14
        : Math.min(this.height - 65, this.worldToScreen(0, 26).y);

      ctx.save();
      ctx.translate(sx, sy);

      // Glow aura
      const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 38);
      g.addColorStop(0, 'rgba(245, 196, 81, 0.55)');
      g.addColorStop(1, 'rgba(245, 196, 81, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(v.kind === 'heli' ? '🚁' : '🚘', 0, 0);

      // Reward pill
      ctx.fillStyle = 'rgba(7, 10, 18, 0.9)';
      ctx.strokeStyle = '#f5c451';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-34, -34, 68, 19, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe082';
      ctx.font = '700 10px Inter, sans-serif';
      ctx.fillText(`+${formatMoney(v.reward)}`, 0, -24);

      ctx.restore();

      this.vipHitboxes.push({ id: v.id, sx, sy, r: 30, x: sx, y: sy });
    }
  }
}
