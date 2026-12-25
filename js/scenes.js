// Small simulations in the space under each project title (desktop only).
// Each scene has step(dt) and draw(); they run only while on screen.
(function () {
  const canvases = document.querySelectorAll("canvas[data-scene]");
  if (!canvases.length) return;

  const TAU = Math.PI * 2;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
  const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

  let ink = {};
  function readColors() {
    const s = getComputedStyle(document.documentElement);
    ["text", "quiet", "line", "slot", "mark", "page"].forEach((k) => { ink[k] = s.getPropertyValue("--" + k).trim(); });
  }

  function text(c, str, x, y, color, align, size) {
    c.font = (size || 13) + 'px "Open Sans", Helvetica, Arial, sans-serif';
    c.textAlign = align || "left";
    c.textBaseline = "alphabetic";
    c.fillStyle = color;
    c.fillText(str, x, y);
  }

  /* ---------- 1. UAV: fly a search pattern until the camera finds the person ---------- */
  function uav(c, S) {
    const rows = 6;
    let path, len, gap, contours, person, d, pos, dir, found, wait, fade;

    function layout() {
      gap = S.h / rows;
      const r = gap / 2, inset = r + 14;
      path = [];
      for (let i = 0; i < rows; i++) {
        const y = gap * (i + 0.5), right = i % 2 === 0;
        const a = right ? inset : S.w - inset, b = right ? S.w - inset : inset;
        for (let k = 0; k <= 40; k++) path.push([a + ((b - a) * k) / 40, y]);
        if (i < rows - 1) for (let k = 1; k < 10; k++) {
          const t = -Math.PI / 2 + (Math.PI * k) / 10;
          path.push([b + (right ? 1 : -1) * Math.cos(t) * r, y + r + Math.sin(t) * r]);
        }
      }
      len = [0];
      for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
      contours = terrain();
    }

    // Contour lines from a few smooth hills, traced once per resize
    function terrain() {
      const hills = [[0.2, 0.3, 0.2, 1], [0.72, 0.24, 0.17, 0.8], [0.52, 0.78, 0.24, 1.05], [0.95, 0.8, 0.16, 0.7]];
      const f = (x, y) => hills.reduce((s, [hx, hy, r, a]) => {
        const dx = (x - hx * S.w) / (r * S.w), dy = (y - hy * S.h) / (r * S.w);
        return s + a * Math.exp(-(dx * dx + dy * dy));
      }, 0);
      const g = 8, out = new Path2D();
      for (let lv = 0.18; lv < 1.1; lv += 0.17) for (let x = 0; x < S.w; x += g) for (let y = 0; y < S.h; y += g) {
        const v = [f(x, y), f(x + g, y), f(x + g, y + g), f(x, y + g)];
        const p = [[x, y], [x + g, y], [x + g, y + g], [x, y + g]], hit = [];
        for (let e = 0; e < 4; e++) {
          const n = (e + 1) % 4;
          if (v[e] < lv !== v[n] < lv) {
            const t = (lv - v[e]) / (v[n] - v[e]);
            hit.push([p[e][0] + (p[n][0] - p[e][0]) * t, p[e][1] + (p[n][1] - p[e][1]) * t]);
          }
        }
        for (let k = 0; k + 1 < hit.length; k += 2) { out.moveTo(...hit[k]); out.lineTo(...hit[k + 1]); }
      }
      return out;
    }

    function at(s) {
      let lo = 0, hi = len.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= s) lo = m; else hi = m; }
      const t = clamp((s - len[lo]) / (len[hi] - len[lo]), 0, 1), a = path[lo], b = path[hi];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }

    function launch(where, start) {
      person = where || [0.15 + Math.random() * 0.7, 0.35 + Math.random() * 0.55];
      d = start || 0; pos = at(d); dir = 0; found = false; wait = 0; fade = 0;
    }

    layout();
    launch([0.66, 0.75], len[len.length - 1] * 0.4);

    return {
      resize: layout,
      down(p) { launch([clamp(p.x / S.w, 0.03, 0.97), clamp(p.y / S.h, 0.04, 0.96)]); },
      step(dt) {
        fade = Math.min(1, fade + dt * 2.5);
        const px = person[0] * S.w, py = person[1] * S.h;
        let next;
        if (!found) {
          d = Math.min(len[len.length - 1], d + dt * 150);
          next = at(d);
          if (Math.abs(next[0] - px) < 10 && Math.abs(next[1] - py) <= gap / 2 + 1) found = true;
          else if (d >= len[len.length - 1]) return launch();
        } else {
          // circle overhead
          wait += dt;
          if (wait > 5.5) { fade = Math.max(0, 1 - (wait - 5.5) * 2.5); if (fade === 0) return launch(); }
          const a = Math.atan2(pos[1] - py, pos[0] - px), a2 = a + dt * 2.6;
          const r = Math.hypot(pos[0] - px, pos[1] - py), r2 = r + (40 - r) * ease(dt, 2);
          next = [px + Math.cos(a2) * r2, py + Math.sin(a2) * r2];
        }
        if (Math.hypot(next[0] - pos[0], next[1] - pos[1]) > 0.01)
          dir += turn(dir, Math.atan2(next[1] - pos[1], next[0] - pos[0])) * ease(dt, 12);
        pos = next;
      },
      draw() {
        c.save();
        c.beginPath(); c.rect(0, 0, S.w, S.h); c.clip();
        c.globalAlpha = fade;
        // ground already covered
        c.lineCap = "butt"; c.lineJoin = "round";
        c.beginPath(); c.moveTo(...path[0]);
        for (let i = 1; i < path.length && len[i] < d; i++) c.lineTo(...path[i]);
        c.lineTo(...at(d));
        c.strokeStyle = ink.slot; c.lineWidth = gap - 3; c.stroke();
        c.globalAlpha = 0.32;
        c.strokeStyle = ink.quiet; c.lineWidth = 1; c.stroke(contours);
        c.globalAlpha = fade;
        // route still to fly
        c.beginPath(); c.moveTo(...at(d));
        for (let i = 0; i < path.length; i++) if (len[i] > d) c.lineTo(...path[i]);
        c.setLineDash([2, 7]); c.strokeStyle = ink.quiet; c.stroke(); c.setLineDash([]);

        const px = person[0] * S.w, py = person[1] * S.h;
        const col = found ? ink.mark : ink.quiet;
        c.fillStyle = col;
        c.beginPath(); c.arc(px, py - 5, 2.6, 0, TAU); c.fill();
        c.beginPath(); c.arc(px, py + 4, 4.4, Math.PI, 0); c.lineTo(px + 4.4, py + 6); c.lineTo(px - 4.4, py + 6); c.fill();
        if (found) {
          const k = 14 + 14 * (1 - ease(wait, 7));
          c.strokeStyle = ink.mark; c.lineWidth = 1.5;
          c.beginPath();
          [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
            c.moveTo(px + sx * k, py + sy * (k - 6)); c.lineTo(px + sx * k, py + sy * k); c.lineTo(px + sx * (k - 6), py + sy * k);
          });
          c.stroke();
        } else {
          // camera footprint
          c.save(); c.translate(pos[0], pos[1]); c.rotate(dir);
          c.strokeStyle = ink.quiet; c.lineWidth = 1; c.strokeRect(-10, -gap / 2 + 2, 20, gap - 4);
          c.restore();
        }
        // fixed-wing aircraft
        c.save(); c.translate(pos[0], pos[1]); c.rotate(dir);
        c.fillStyle = ink.text; c.strokeStyle = ink.page; c.lineWidth = 2;
        c.beginPath();
        [[15, 0], [11, -2], [5, -2], [2, -21], [-3, -21], [-3, -2], [-11, -1.4], [-13, -7], [-16, -7], [-15, 0],
         [-16, 7], [-13, 7], [-11, 1.4], [-3, 2], [-3, 21], [2, 21], [5, 2], [11, 2]].forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q)));
        c.closePath(); c.stroke(); c.fill(); c.restore();
        c.restore();
      },
      // The field stands for the 1 square mile the real aircraft covers in 30 minutes
      note() {
        const part = d / len[len.length - 1], m = Math.floor(part * 30);
        return found ? "Person found after " + Math.max(1, m) + " min" : part.toFixed(2) + " mi² searched, " + m + " min";
      },
    };
  }

  /* ---------- 2. BMS: load the pack until the weakest cell trips the cutoff ---------- */
  function bms(c, S) {
    const FULL = 4.2, CUTOFF = 3.0, MAX_A = 250;
    const drain = [1, 1.05, 0.97, 1.12];
    let q = [0.93, 0.92, 0.94, 0.91], amps = 0, open = false, spin = 0, gate = 0, held = false;
    const volts = (i) => CUTOFF + (FULL - CUTOFF) * q[i] - 0.1 * (amps / MAX_A) * q[i];

    return {
      resize() {},
      down() { held = true; },
      up() { held = false; },
      step(dt) {
        const want = open ? 0 : held ? MAX_A : 14;
        amps += (want - amps) * ease(dt, open ? 14 : 2.2);
        if (held && !open) q = q.map((v, i) => Math.max(0, v - (dt * amps * drain[i]) / MAX_A / 6));
        else q = q.map((v, i) => v + (1 - v) * ease(dt, open ? 0.55 : 0.12));
        if (Math.min(...q) <= 0.005) { open = true; held = false; }
        if (open && Math.min(...q) > 0.75) open = false;
        gate += ((open ? 1 : 0) - gate) * ease(dt, 12);
        S.rate = (S.rate || 0) + ((amps / MAX_A) * 22 - (S.rate || 0)) * ease(dt, 1.6);
        spin += dt * S.rate;
      },
      draw() {
        c.save(); c.translate(1, 0);
        const n = 4, r = Math.min(S.h * 0.2, S.w * 0.11, 62);
        const mx = S.w - r - 10, busY = S.h * 0.07;
        const packW = Math.min(mx - r - 90, 340), pitch = packW / n, cw = pitch * 0.56;
        const top = S.h * 0.22, ch = S.h * 0.56, base = top + ch;
        const hot = open ? ink.mark : ink.text;
        c.lineWidth = 1.5; c.lineCap = "round"; c.lineJoin = "round";

        // series wiring between cells
        c.strokeStyle = ink.quiet; c.beginPath();
        for (let i = 0; i < n; i++) {
          const x = pitch * i + cw / 2;
          if (i < n - 1) { // this cell's bottom to the next one's top
            const gx = pitch * i + cw + (pitch - cw) / 2;
            c.moveTo(x, base); c.lineTo(x, base + 12); c.lineTo(gx, base + 12); c.lineTo(gx, top - 16); c.lineTo(x + pitch, top - 16); c.lineTo(x + pitch, top - 6);
          }
        }
        // positive rail, broken by the cutoff switch
        const sx = pitch * n + 6, x0 = cw / 2;
        c.moveTo(x0, top - 6); c.lineTo(x0, busY); c.lineTo(sx, busY);
        c.moveTo(sx + 44, busY); c.lineTo(mx, busY); c.lineTo(mx, S.h * 0.5 - r - 7);
        // return
        const xn = pitch * (n - 1) + cw / 2;
        c.moveTo(xn, base); c.lineTo(xn, base + 26); c.lineTo(mx, base + 26); c.lineTo(mx, S.h * 0.5 + r + 7);
        c.stroke();

        c.save(); c.translate(sx, busY); c.rotate(-gate * 0.6);
        c.strokeStyle = hot; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(44, 0); c.stroke(); c.restore();
        c.fillStyle = hot;
        [sx, sx + 44].forEach((x) => { c.beginPath(); c.arc(x, busY, 3.5, 0, TAU); c.fill(); });

        for (let i = 0; i < n; i++) {
          const x = pitch * i, low = q[i] < 0.15;
          const fh = (ch - 8) * q[i];
          c.fillStyle = low ? ink.mark : ink.line; c.fillRect(x + 4, base - 4 - fh, cw - 8, fh);
          c.fillStyle = low ? ink.mark : ink.quiet; if (fh > 1) c.fillRect(x + 4, base - 4 - fh, cw - 8, 1.5);
          c.strokeStyle = ink.quiet; c.lineWidth = 1.5; c.strokeRect(x, top, cw, ch);
          c.fillStyle = ink.quiet; c.fillRect(x + cw * 0.32, top - 6, cw * 0.36, 6);
          text(c, volts(i).toFixed(2) + (pitch > 52 ? " V" : ""), x + cw / 2, base + 46, low ? ink.mark : ink.text, "center");
        }

        // thruster, seen from the front
        const my = S.h * 0.5;
        c.strokeStyle = ink.quiet; c.lineWidth = 1.5;
        c.beginPath(); c.arc(mx, my, r + 7, 0, TAU); c.stroke();
        const blur = clamp((S.rate || 0) / 22, 0, 1);
        if (blur > 0.05) { c.globalAlpha = blur * 0.6; c.fillStyle = ink.line; c.beginPath(); c.arc(mx, my, r, 0, TAU); c.fill(); c.globalAlpha = 1; }
        c.save(); c.translate(mx, my); c.rotate(spin);
        c.fillStyle = ink.text; c.globalAlpha = 1 - blur * 0.45;
        for (let k = 0; k < 3; k++) {
          c.rotate(TAU / 3); c.beginPath(); c.moveTo(0, 0);
          c.bezierCurveTo(r * 0.35, -r * 0.5, r * 0.6, -r * 0.7, r * 0.3, -r * 0.95);
          c.bezierCurveTo(r * 0.05, -r * 1.02, -r * 0.1, -r * 0.6, 0, 0); c.fill();
        }
        c.globalAlpha = 1; c.beginPath(); c.arc(0, 0, r * 0.17, 0, TAU); c.fill(); c.restore();
        c.restore();
      },
      note() {
        const v = [0, 1, 2, 3].reduce((s, i) => s + volts(i), 0).toFixed(1);
        return open ? "Low voltage cutoff: load disconnected" : v + " V pack, " + Math.round(amps) + " A";
      },
    };
  }

  /* ---------- 3. Radar: the forward wedge follows the cursor ---------- */
  function radar(c, S) {
    const MILES = 25, HALF = Math.PI / 6;
    let aim = -Math.PI / 2 + 0.75, t = 0, planes = [], seen = 0;
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + 0.4, r = 5 + ((i * 7.3) % 27);
      planes.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, h: i * 1.9 + 0.6, v: 0.32 + (i % 4) * 0.07, lit: 0 });
    }
    const mid = () => [S.w / 2, S.h / 2];
    const scale = () => (S.h / 2 - 16) / MILES;

    return {
      resize() {},
      step(dt) {
        t += dt; seen = 0;
        const [cx, cy] = mid(), p = S.ptr;
        aim += p.inside ? turn(aim, Math.atan2(p.y - cy, p.x - cx)) * ease(dt, 8) : 0.3 * dt;
        const ex = S.w / 2 / scale() + 2, ey = S.h / 2 / scale() + 2;
        planes.forEach((q) => {
          q.x += Math.cos(q.h) * q.v * dt; q.y += Math.sin(q.h) * q.v * dt;
          if (q.x > ex) q.x = -ex; if (q.x < -ex) q.x = ex;
          if (q.y > ey) q.y = -ey; if (q.y < -ey) q.y = ey;
          const r = Math.hypot(q.x, q.y);
          const on = r < MILES && r > 1 && Math.abs(turn(aim, Math.atan2(q.y, q.x))) < HALF;
          if (on) seen++;
          q.lit += ((on ? 1 : 0) - q.lit) * ease(dt, 10);
        });
      },
      draw() {
        const [cx, cy] = mid(), k = scale(), R = MILES * k;
        c.lineWidth = 1; c.lineCap = "round"; c.lineJoin = "round";
        c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, aim - HALF, aim + HALF); c.closePath();
        c.fillStyle = ink.slot; c.fill(); c.strokeStyle = ink.quiet; c.stroke();
        c.strokeStyle = ink.line;
        [0.2, 0.6, 1].forEach((f) => { c.beginPath(); c.arc(cx, cy, R * f, 0, TAU); c.stroke(); });
        c.beginPath();
        for (let i = 0; i < 72; i++) {
          const a = (i * TAU) / 72, o = i % 6 ? 4 : 9;
          c.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.lineTo(cx + Math.cos(a) * (R - o), cy + Math.sin(a) * (R - o));
        }
        c.strokeStyle = ink.quiet; c.stroke();
        text(c, "N", cx, cy - R - 5, ink.quiet, "center", 12);

        c.fillStyle = ink.text; c.beginPath(); c.arc(cx, cy, 3.5, 0, TAU); c.fill();

        planes.forEach((q) => {
          const x = cx + q.x * k, y = cy + q.y * k, on = q.lit > 0.5, far = Math.hypot(q.x, q.y) > MILES;
          if (y < 10 || y > S.h - 10) return;
          c.save(); c.translate(x, y); c.rotate(q.h); c.globalAlpha = far ? 0.35 : 1;
          c.fillStyle = on ? ink.mark : ink.quiet;
          c.beginPath();
          [[9, 0], [6, -1.5], [2, -1.5], [-3, -9], [-5, -9], [-2.5, -1.5], [-6, -1.2], [-8, -4], [-9.5, -4], [-8.5, 0],
           [-9.5, 4], [-8, 4], [-6, 1.2], [-2.5, 1.5], [-5, 9], [-3, 9], [2, 1.5], [6, 1.5]].forEach((z, i) => (i ? c.lineTo(...z) : c.moveTo(...z)));
          c.closePath(); c.fill(); c.restore();
          if (on) {
            const deg = Math.round(((Math.atan2(q.y, q.x) + Math.PI / 2) * 360) / TAU + 360) % 360;
            const right = q.x >= 0;
            c.strokeStyle = ink.slot; c.lineWidth = 5; c.font = '12px "Open Sans", Helvetica, Arial, sans-serif'; c.textAlign = right ? "left" : "right";
            c.strokeText(Math.round(Math.hypot(q.x, q.y)) + " mi, " + deg + "°", x + (right ? 14 : -14), y + 4);
            text(c, Math.round(Math.hypot(q.x, q.y)) + " mi, " + deg + "°", x + (right ? 14 : -14), y + 4, ink.text, right ? "left" : "right", 12);
          }
        });
      },
      note() {
        const deg = Math.round(((aim + Math.PI / 2) * 360) / TAU + 720000) % 360;
        return "Facing " + deg + "°, " + seen + " in view";
      },
    };
  }

  /* ---------- 4. Remote: drag the stick, steer the boat ---------- */
  function remote(c, S) {
    let sx = 0, sy = 0, held = false, used = 0, t = 0;
    let b = { x: 0.62, y: 0.5, h: -0.5, v: 0 }, wake = [], pulses = [], beat = 0;
    const pad = () => { const r = Math.min(S.h * 0.2, S.w * 0.12, 66); return { r, x: r + 4, y: S.h / 2 }; };
    const pond = () => { const p = pad(), l = p.x + p.r + 44; return { l, w: S.w - l, t: 0, h: S.h }; };

    return {
      resize() { wake = []; },
      down() { held = true; },
      up() { held = false; used = t; },
      step(dt) {
        t += dt;
        const p = pad(), w = pond();
        let tx = 0, ty = 0;
        if (held) {
          tx = (S.ptr.x - p.x) / (p.r * 0.8); ty = (S.ptr.y - p.y) / (p.r * 0.8);
          const m = Math.hypot(tx, ty); if (m > 1) { tx /= m; ty /= m; }
        } else if (!used || t - used > 3) {
          // nobody is driving: wander, and head back in near the edges
          const px = b.x * w.w, py = b.y * w.h, m = 70;
          const edge = px < m || px > w.w - m || py < m || py > w.h - m;
          tx = edge ? clamp(turn(b.h, Math.atan2(w.h / 2 - py, w.w / 2 - px)) * 1.2, -1, 1) : Math.sin(t * 0.7) * 0.6;
          ty = -0.6;
        }
        sx += (tx - sx) * ease(dt, 14); sy += (ty - sy) * ease(dt, 14);
        b.v += (-sy * 95 - b.v) * ease(dt, 1.8);
        b.h += sx * dt * 2.4 * clamp(b.v / 45, -1, 1);
        b.x += (Math.cos(b.h) * b.v * dt) / w.w; b.y += (Math.sin(b.h) * b.v * dt) / w.h;
        let jump = false;
        ["x", "y"].forEach((k) => { if (b[k] < -0.03) { b[k] = 1.03; jump = true; } if (b[k] > 1.03) { b[k] = -0.03; jump = true; } });
        wake.push({ x: w.l + b.x * w.w - Math.cos(b.h) * 13, y: b.y * w.h - Math.sin(b.h) * 13, h: b.h, a: 0, s: Math.abs(b.v) / 95, jump });
        wake.forEach((q) => { q.a += dt; }); wake = wake.filter((q) => q.a < 2.6);
        beat += dt;
        if (beat > 0.5) { beat = 0; if (Math.hypot(sx, sy) > 0.08) pulses.push(0); }
        pulses = pulses.map((q) => q + dt).filter((q) => q < 1.1);
      },
      draw() {
        const p = pad(), w = pond();
        c.lineCap = "round"; c.lineJoin = "round";
        // stick
        c.lineWidth = 1.5; c.strokeStyle = ink.quiet;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.stroke();
        c.strokeStyle = ink.line; c.lineWidth = 1;
        c.beginPath(); c.arc(p.x, p.y, p.r * 0.42, 0, TAU);
        [0, 1, 2, 3].forEach((i) => { const a = (i * TAU) / 4; c.moveTo(p.x + Math.cos(a) * p.r * 0.8, p.y + Math.sin(a) * p.r * 0.8); c.lineTo(p.x + Math.cos(a) * p.r * 0.92, p.y + Math.sin(a) * p.r * 0.92); });
        c.stroke();
        const kx = p.x + sx * p.r * 0.55, ky = p.y + sy * p.r * 0.55;
        c.strokeStyle = ink.quiet; c.lineWidth = 7; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(kx, ky); c.stroke();
        c.fillStyle = held ? ink.mark : ink.text; c.beginPath(); c.arc(kx, ky, p.r * 0.3, 0, TAU); c.fill();
        // radio pulses
        c.save(); c.beginPath(); c.rect(p.x + p.r, 0, w.l - p.x - p.r + 40, S.h); c.clip();
        pulses.forEach((q) => {
          c.globalAlpha = 1 - q / 1.1; c.strokeStyle = ink.mark; c.lineWidth = 1.5;
          c.beginPath(); c.arc(p.x, p.y, p.r + 8 + q * 60, -0.42, 0.42); c.stroke();
        });
        c.restore();
        // water
        c.save(); c.beginPath(); c.rect(w.l, 0, w.w, w.h); c.clip();
        c.strokeStyle = ink.line; c.lineWidth = 1; c.beginPath();
        for (let y = 14, row = 0; y < w.h; y += 26, row++) for (let x = w.l + (row % 2) * 34 + 8; x < S.w - 24; x += 68) {
          const o = Math.sin(t * 0.9 + x * 0.03 + row) * 3;
          c.moveTo(x + o, y); c.quadraticCurveTo(x + 5 + o, y - 4, x + 10 + o, y); c.quadraticCurveTo(x + 15 + o, y + 4, x + 20 + o, y);
        }
        c.stroke();
        // wake spreads as it ages
        c.lineWidth = 1.5; c.strokeStyle = ink.quiet;
        [-1, 1].forEach((side) => {
          for (let i = 1; i < wake.length; i++) {
            const a = wake[i - 1], z = wake[i]; if (z.jump) continue;
            const oa = 3 + a.a * 9, oz = 3 + z.a * 9;
            c.globalAlpha = (1 - z.a / 2.6) * z.s;
            c.beginPath(); c.moveTo(a.x - Math.sin(a.h) * oa * side, a.y + Math.cos(a.h) * oa * side);
            c.lineTo(z.x - Math.sin(z.h) * oz * side, z.y + Math.cos(z.h) * oz * side); c.stroke();
          }
        });
        c.globalAlpha = 1;
        c.translate(w.l + b.x * w.w, b.y * w.h); c.rotate(b.h);
        c.fillStyle = ink.text; c.beginPath(); c.moveTo(20, 0); c.quadraticCurveTo(9, -9, -13, -7.5); c.lineTo(-13, 7.5); c.quadraticCurveTo(9, 9, 20, 0); c.fill();
        c.fillStyle = ink.page; c.fillRect(-7, -4, 10, 8);
        c.restore();
      },
      note() { return ""; },
    };
  }

  const makers = { uav, bms, radar, remote };

  /* ---------- Runner ---------- */
  const scenes = Array.from(canvases, (el) => {
    const c = el.getContext("2d"), note = el.parentElement.querySelector(".scene-note");
    const S = { w: 0, h: 0, ptr: { x: 0, y: 0, inside: false } };
    const it = { el, on: false, sim: null, last: "" };
    it.fit = function () {
      const w = el.clientWidth, h = el.clientHeight, r = Math.min(2, window.devicePixelRatio || 1);
      if (!w || !h) return;
      if (w !== S.w || h !== S.h || !it.sim) {
        S.w = w; S.h = h; el.width = Math.round(w * r); el.height = Math.round(h * r); c.setTransform(r, 0, 0, r, 0, 0);
        if (it.sim) it.sim.resize(); else it.sim = makers[el.dataset.scene](c, S);
      }
      it.draw();
    };
    it.draw = function () {
      if (!it.sim) return;
      c.clearRect(0, 0, S.w, S.h); it.sim.draw();
      const n = it.sim.note(); if (n !== it.last) note.textContent = it.last = n;
    };
    const place = (e) => { const b = el.getBoundingClientRect(); S.ptr.x = e.clientX - b.left; S.ptr.y = e.clientY - b.top; };
    el.addEventListener("pointermove", (e) => { place(e); S.ptr.inside = true; wake(); });
    el.addEventListener("pointerleave", () => { S.ptr.inside = false; });
    el.addEventListener("pointerdown", (e) => {
      if (e.button || !it.sim) return;
      place(e); S.ptr.inside = true; it.used = true;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
      if (it.sim.down) it.sim.down(S.ptr); wake();
    });
    ["pointerup", "pointercancel"].forEach((k) => el.addEventListener(k, () => { if (it.sim && it.sim.up) it.sim.up(); }));
    return it;
  });

  let frame = 0, then = 0;
  function tick(now) {
    const dt = Math.min(0.05, (now - then) / 1000 || 0); then = now;
    let busy = false;
    scenes.forEach((s) => {
      // With reduced motion on, a scene stays still until the visitor touches it
      if (!s.on || !s.sim || (calm.matches && !s.used && !s.el.matches(":hover"))) return;
      s.sim.step(dt); s.draw(); busy = true;
    });
    frame = busy ? requestAnimationFrame(tick) : 0;
  }
  function wake() { if (!frame) { then = performance.now(); frame = requestAnimationFrame(tick); } }

  readColors();
  new MutationObserver(() => { readColors(); scenes.forEach((s) => s.draw()); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const size = new ResizeObserver(() => { scenes.forEach((s) => s.fit()); wake(); });
  const view = new IntersectionObserver((es) => {
    es.forEach((e) => { scenes.find((s) => s.el === e.target).on = e.isIntersecting; }); wake();
  });
  scenes.forEach((s) => { size.observe(s.el); view.observe(s.el); });
  if (document.fonts) document.fonts.ready.then(() => scenes.forEach((s) => s.draw()));
})();
