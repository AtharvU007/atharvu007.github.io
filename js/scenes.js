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
    const rows = 6, MARGIN = 24; // MARGIN keeps the whole aircraft inside the map
    let path, len, gap, contours, person, spotted, d, pos, dir, found, wait, fade;

    function layout() {
      gap = S.h / rows;
      // A turn's outer edge reaches one full swath past where it starts, so turn that far from the sides
      const r = gap / 2, inset = gap;
      path = [];
      for (let i = 0; i < rows; i++) {
        const y = gap * (i + 0.5), right = i % 2 === 0;
        let a = right ? inset : S.w - inset, b = right ? S.w - inset : inset;
        if (i === 0) a = MARGIN;
        if (i === rows - 1) b = right ? S.w - MARGIN : MARGIN;
        for (let k = 0; k <= 40; k++) path.push([a + ((b - a) * k) / 40, y]);
        if (i < rows - 1) for (let k = 1; k < 16; k++) {
          const t = -Math.PI / 2 + (Math.PI * k) / 16;
          path.push([b + (right ? 1 : -1) * Math.cos(t) * r, y + r + Math.sin(t) * r]);
        }
      }
      len = [0];
      for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
      contours = terrain();
      if (person) spotted = firstSight();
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

    // How far along the route the camera first sees the person (or comes closest, in a corner)
    function firstSight() {
      const px = person[0] * S.w, py = person[1] * S.h;
      let best = 0, near = Infinity;
      for (let i = 1; i < path.length; i++) {
        const h = Math.atan2(path[i][1] - path[i - 1][1], path[i][0] - path[i - 1][0]);
        const dx = px - path[i][0], dy = py - path[i][1];
        if (Math.abs(dx * Math.cos(h) + dy * Math.sin(h)) < 9 && Math.abs(dy * Math.cos(h) - dx * Math.sin(h)) <= gap / 2 + 1) return len[i];
        if (Math.hypot(dx, dy) < near) { near = Math.hypot(dx, dy); best = len[i]; }
      }
      return best;
    }

    function launch(where, start) {
      person = where || [0.15 + Math.random() * 0.7, 0.35 + Math.random() * 0.55];
      spotted = firstSight();
      d = start || 0; pos = at(d); dir = 0; found = false; wait = 0; fade = 0;
    }

    layout();
    launch([0.66, 0.75], len[len.length - 1] * 0.4);

    return {
      resize: layout,
      down(p) { launch([clamp(p.x, 18, S.w - 18) / S.w, clamp(p.y, 18, S.h - 18) / S.h]); },
      step(dt) {
        fade = Math.min(1, fade + dt * 2.5);
        let next;
        if (!found) {
          d = Math.min(spotted, d + dt * 150);
          next = at(d);
          found = d >= spotted;
        } else {
          // circle overhead, shifted inward when the person is near an edge
          const R = 38, ox = clamp(person[0] * S.w, R + MARGIN, S.w - R - MARGIN), oy = clamp(person[1] * S.h, R + MARGIN, S.h - R - MARGIN);
          wait += dt;
          if (wait > 5.5) { fade = Math.max(0, 1 - (wait - 5.5) * 2.5); if (fade === 0) return launch(); }
          const a = Math.atan2(pos[1] - oy, pos[0] - ox) + dt * 2.6;
          const r = Math.hypot(pos[0] - ox, pos[1] - oy), r2 = r + (R - r) * ease(dt, 2.5);
          next = [clamp(ox + Math.cos(a) * r2, MARGIN, S.w - MARGIN), clamp(oy + Math.sin(a) * r2, MARGIN, S.h - MARGIN)];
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
        c.fillStyle = found ? ink.mark : ink.quiet;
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
          c.strokeStyle = ink.quiet; c.lineWidth = 1; c.strokeRect(-9, -gap / 2 + 2, 24, gap - 4);
          c.restore();
        }
        aircraft();
        c.restore();
      },
      // The field stands for the 1 square mile the real aircraft covers in 30 minutes
      note() {
        const part = d / len[len.length - 1], m = Math.floor(part * 30);
        return found ? "Person found after " + Math.max(1, m) + " min" : part.toFixed(2) + " mi² searched, " + m + " min";
      },
    };

    // Seen from above: straight unswept wing, short pod, pusher prop, twin booms to one straight tailplane
    function aircraft() {
      const s = Math.min(1, gap / 58);
      c.save(); c.translate(pos[0], pos[1]); c.rotate(dir); c.scale(s, s);
      const body = new Path2D();
      body.rect(-1, -24, 7, 48);                                    // wing
      body.rect(-20.5, -9.6, 4.5, 19.2);                            // tailplane
      body.rect(-22, -9.2, 25, 1.9); body.rect(-22, 7.3, 25, 1.9);  // booms
      body.moveTo(-6, -2.6); body.lineTo(8, -3.2);                  // pod
      body.bezierCurveTo(14.5, -3.2, 17, -1.6, 17, 0); body.bezierCurveTo(17, 1.6, 14.5, 3.2, 8, 3.2);
      body.lineTo(-6, 2.6); body.closePath();
      c.strokeStyle = ink.page; c.lineWidth = 2.5; c.lineJoin = "round"; c.stroke(body);
      c.fillStyle = ink.text; c.fill(body, "nonzero");
      c.fillRect(-8, -0.9, 2.5, 1.8);
      c.strokeStyle = ink.text; c.lineWidth = 1.4; c.lineCap = "round";
      c.beginPath(); c.moveTo(-8.6, -5.6); c.lineTo(-8.6, 5.6); c.stroke(); // prop, behind the wing
      c.restore();
    }
  }

  /* ---------- 2. BMS: load the pack until the weakest cell trips the cutoff ---------- */
  function bms(c, S) {
    const FULL = 4.2, CUTOFF = 3.0, MAX_A = 250;
    const drain = [1, 1.05, 0.97, 1.12];
    let q = [0.93, 0.92, 0.94, 0.91], amps = 0, open = false, spin = 0.35, rate = 0, held = false;
    const volts = (i) => CUTOFF + (FULL - CUTOFF) * q[i] - 0.1 * (amps / MAX_A) * q[i];

    // A line with its corners cut at 45 degrees, the way board traces are routed
    function trace(pts, cut) {
      c.moveTo(...pts[0]);
      for (let i = 1; i < pts.length - 1; i++) {
        const [a, b, d] = [pts[i - 1], pts[i], pts[i + 1]];
        const near = (p) => { const l = Math.hypot(p[0] - b[0], p[1] - b[1]), k = Math.min(cut, l / 2) / (l || 1); return [b[0] + (p[0] - b[0]) * k, b[1] + (p[1] - b[1]) * k]; };
        c.lineTo(...near(a)); c.lineTo(...near(d));
      }
      c.lineTo(...pts[pts.length - 1]);
    }

    // The board: cell taps along the bottom edge, a monitor chip, and two transistors in the main
    // current path that the chip shuts off at low voltage.
    function board(x, w, y, h, laneY) {
      const on = open ? ink.mark : ink.text, wire = open ? ink.mark : ink.quiet;
      const chip = Math.min(h * 0.4, (x[2] - x[1]) * 0.62), cx = (x[1] + x[2]) / 2, cy = y + h * 0.46;
      const pinY = cy + chip / 2, pin = chip / 6, top = y + h * 0.14, fw = Math.min(17, w * 0.06), fh = fw * 0.95;
      const f1 = x[3] - fw * 0.4, f2 = f1 + fw * 1.9;
      c.fillStyle = ink.slot; c.strokeStyle = ink.quiet; c.lineWidth = 1.5;
      c.beginPath(); c.roundRect(0, y, w, h, 7); c.fill(); c.stroke();
      c.lineWidth = 1; c.fillStyle = ink.page;
      [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]].forEach(([hx, hy]) => { c.beginPath(); c.arc(hx, y + hy, 3, 0, TAU); c.fill(); c.stroke(); });

      // cell taps to the chip; outer ones run above inner ones so none cross
      const lane = [0.3, 0.62, 0.8, 0.5, 0.2], room = y + h - 9 - (pinY + 4);
      c.strokeStyle = ink.quiet; c.beginPath();
      x.forEach((px, k) => { const ly = pinY + 4 + room * lane[k], ex = cx + (k - 2) * pin; trace([[px, y + h - 6], [px, ly], [ex, ly], [ex, pinY]], 5); });
      c.stroke();
      // gate lines
      c.strokeStyle = wire; c.beginPath();
      [f1, f2].forEach((f, k) => { const gy = cy + chip * (0.3 - 0.3 * k) * 0.8; trace([[cx + chip / 2, gy], [f, gy], [f, laneY + fh / 2]], 5); });
      c.stroke();
      // main current path
      c.lineWidth = 3; c.lineCap = "butt"; c.strokeStyle = ink.text; c.beginPath();
      trace([[x[0], y + h - 6], [x[0], top + 7], [x[0] + 7, top], [cx + chip * 0.8, top], [cx + chip * 0.8 + (laneY - top), laneY], [f1 - fw / 2, laneY]], 0); c.stroke();
      c.strokeStyle = open ? ink.line : ink.text; c.beginPath();
      c.moveTo(f1 + fw / 2, laneY); c.lineTo(f2 - fw / 2, laneY); c.moveTo(f2 + fw / 2, laneY); c.lineTo(w, laneY); c.stroke();
      // transistors: solid while conducting, hollow once shut off
      c.lineWidth = 1.5; c.strokeStyle = on; c.fillStyle = open ? ink.slot : ink.text;
      [f1, f2].forEach((f) => { c.beginPath(); c.roundRect(f - fw / 2, laneY - fh / 2, fw, fh, 2); c.fill(); c.stroke(); });
      // chip
      c.strokeStyle = ink.text; c.lineWidth = 1.2; c.beginPath();
      for (let k = -2; k <= 2; k++) {
        const o = k * pin, e = chip / 2;
        c.moveTo(cx + o, cy - e - 3.5); c.lineTo(cx + o, cy - e); c.moveTo(cx + o, cy + e); c.lineTo(cx + o, cy + e + 3.5);
        c.moveTo(cx - e - 3.5, cy + o); c.lineTo(cx - e, cy + o); c.moveTo(cx + e, cy + o); c.lineTo(cx + e + 3.5, cy + o);
      }
      c.stroke();
      c.fillStyle = ink.page; c.strokeStyle = ink.text; c.lineWidth = 1.5;
      c.beginPath(); c.roundRect(cx - chip / 2, cy - chip / 2, chip, chip, 2.5); c.fill(); c.stroke();
      c.fillStyle = on; c.beginPath(); c.arc(cx - chip * 0.29, cy - chip * 0.29, 1.9, 0, TAU); c.fill();
      // solder pads
      c.fillStyle = ink.text;
      x.forEach((px) => { c.beginPath(); c.roundRect(px - 3.5, y + h - 11, 7, 11, 1.5); c.fill(); });
    }

    // Ducted thruster from the front. Water is dense, so the prop has a wide hub and three short,
    // broad blades with square tips that follow the nozzle wall.
    function thruster(mx, my, R) {
      const p = R * 0.785, hub = R * 0.41, blur = clamp(rate / 20, 0, 1), at = (deg, r) => [Math.cos((deg * TAU) / 360) * r, Math.sin((deg * TAU) / 360) * r];
      c.save(); c.translate(mx, my);
      c.fillStyle = ink.slot; c.strokeStyle = ink.quiet; c.lineWidth = 1.5;
      c.beginPath(); c.arc(0, 0, R, 0, TAU); c.arc(0, 0, R * 0.82, 0, TAU, true); c.fill();
      c.beginPath(); c.arc(0, 0, R, 0, TAU); c.moveTo(R * 0.82, 0); c.arc(0, 0, R * 0.82, 0, TAU); c.stroke();
      // struts that hold the motor
      c.strokeStyle = ink.line; c.lineWidth = Math.max(3, R * 0.07); c.beginPath();
      [30, 150, 270].forEach((d) => { c.moveTo(...at(d, hub)); c.lineTo(...at(d, R * 0.81)); }); c.stroke();
      if (blur > 0.05) { c.globalAlpha = blur * 0.45; c.fillStyle = ink.quiet; c.beginPath(); c.arc(0, 0, p, 0, TAU); c.fill(); }
      c.rotate(spin);
      c.globalAlpha = 1 - blur * 0.35; c.fillStyle = ink.text;
      for (let k = 0; k < 3; k++) {
        const o = k * 120;
        c.beginPath(); c.moveTo(...at(o - 30, hub * 0.96));
        c.quadraticCurveTo(...at(o - 27, p * 0.9), ...at(o - 10, p));
        c.arc(0, 0, p, ((o - 10) * TAU) / 360, ((o + 15) * TAU) / 360);
        c.quadraticCurveTo(...at(o + 14, p * 0.72), ...at(o + 17, hub * 0.96));
        c.closePath(); c.fill();
      }
      c.globalAlpha = 1;
      c.strokeStyle = ink.page; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, hub, 0, TAU); c.fill(); c.stroke();
      // nose cone and its screws
      c.fillStyle = ink.page; c.lineWidth = 1.2; c.strokeStyle = ink.quiet;
      c.beginPath(); c.arc(0, 0, hub * 0.42, 0, TAU); c.stroke();
      [45, 225].forEach((d) => { c.beginPath(); c.arc(...at(d, hub * 0.7), Math.max(1.4, R * 0.026), 0, TAU); c.fill(); });
      c.restore();
    }

    return {
      resize() {},
      down() { held = true; },
      up() { held = false; },
      step(dt) {
        const want = open ? 0 : held ? MAX_A : 14;
        amps += (want - amps) * ease(dt, open ? 14 : 2.2);
        if (held && !open) q = q.map((v, i) => Math.max(0, v - (dt * amps * drain[i]) / MAX_A / 6));
        else q = q.map((v) => v + (1 - v) * ease(dt, open ? 0.55 : 0.12));
        if (Math.min(...q) <= 0.005) { open = true; held = false; }
        if (open && Math.min(...q) > 0.75) open = false;
        rate += ((amps / MAX_A) * 20 - rate) * ease(dt, 1.6);
        spin += dt * rate;
      },
      draw() {
        const R = Math.min(S.h * 0.2, S.w * 0.118, 78), mx = S.w - R - 2;
        const bw = Math.min(mx - R - 44, 350), pitch = (bw - 40) / 3.56, cw = pitch * 0.56;
        const by = 1, bh = S.h * 0.27, laneY = by + bh * 0.34;
        const top = S.h * 0.46, ch = S.h * 0.38, base = top + ch, link = top - 18, low = base + 13;
        const mid = (i) => 1 + pitch * i + cw / 2, tapN = 1 + pitch * 3 + cw + 15, my = (laneY + low) / 2;
        c.lineJoin = "round"; c.lineCap = "round";

        // thin sense wires to the board
        c.strokeStyle = ink.quiet; c.lineWidth = 1; c.beginPath();
        for (let i = 1; i < 4; i++) { c.moveTo(mid(i), link); c.lineTo(mid(i), by + bh); }
        c.moveTo(tapN, low); c.lineTo(tapN, by + bh); c.stroke();
        // power wiring: cells in series, out through the board, around the thruster and back
        c.lineWidth = 2; c.beginPath();
        for (let i = 0; i < 3; i++) {
          const gx = 1 + pitch * i + cw + (pitch - cw) / 2;
          c.moveTo(mid(i), base); c.lineTo(mid(i), low); c.lineTo(gx, low); c.lineTo(gx, link); c.lineTo(mid(i + 1), link); c.lineTo(mid(i + 1), top - 6);
        }
        c.moveTo(mid(0), top - 6); c.lineTo(mid(0), by + bh);
        c.moveTo(mid(3), base); c.lineTo(mid(3), low); c.lineTo(mx, low); c.lineTo(mx, my + R); c.stroke();
        c.strokeStyle = open ? ink.line : ink.quiet; c.beginPath(); c.moveTo(bw, laneY); c.lineTo(mx, laneY); c.lineTo(mx, my - R); c.stroke();
        c.fillStyle = ink.quiet;
        [[mid(1), link], [mid(2), link], [mid(3), link], [tapN, low]].forEach((j) => { c.beginPath(); c.arc(...j, 2.6, 0, TAU); c.fill(); });

        board([mid(0), mid(1), mid(2), mid(3), tapN], bw, by, bh, laneY);

        for (let i = 0; i < 4; i++) {
          const x = 1 + pitch * i, weak = q[i] < 0.15, fh = (ch - 8) * q[i];
          c.fillStyle = weak ? ink.mark : ink.line; c.fillRect(x + 4, base - 4 - fh, cw - 8, fh);
          c.fillStyle = weak ? ink.mark : ink.quiet; if (fh > 1) c.fillRect(x + 4, base - 4 - fh, cw - 8, 1.5);
          c.strokeStyle = ink.quiet; c.lineWidth = 1.5; c.strokeRect(x, top, cw, ch);
          c.fillStyle = ink.quiet; c.fillRect(x + cw * 0.32, top - 6, cw * 0.36, 6);
          text(c, volts(i).toFixed(2) + (pitch > 58 ? " V" : ""), Math.max(x + cw / 2, 14), base + 34, weak ? ink.mark : ink.text, "center");
        }
        thruster(mx, my, R);
      },
      note() {
        const v = [0, 1, 2, 3].reduce((s, i) => s + volts(i), 0).toFixed(1);
        return open ? "Low voltage cutoff: load disconnected" : v + " V pack, " + Math.round(amps) + " A";
      },
    };
  }

  /* ---------- 3. Radar: drawn like the real device's screen, over Pittsburgh ---------- */
  function radar(c, S) {
    const NM = 20, HALF = Math.PI / 6, HURRY = 6; // range, half the view's width, planes fly 6x real time
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const rgba = (hex, a) => "rgba(" + rgb(hex).join(",") + "," + a + ")";
    // The site's grays in place of the device's magenta and blue: bright is in view, dim is in
    // range, and the accent marks only the plane you point at.
    const tones = () => {
      const a = rgb(ink.quiet), b = rgb(ink.slot);
      return { scope: ink.slot, text: ink.text, quiet: ink.quiet, line: ink.line, view: ink.text, range: "rgb(" + a.map((v, i) => Math.round(v * 0.72 + b[i] * 0.28)).join(",") + ")", on: ink.page, mark: ink.mark };
    };
    // Nautical miles east and south of the radar, near CMU
    const geo = (lat, lon) => [(lon + 79.9394) * 45.66, (40.4419 - lat) * 60];

    const rivers = [
      [[40.7, -79.68], [40.61, -79.73], [40.57, -79.765], [40.545, -79.785], [40.535, -79.84], [40.5, -79.87], [40.49, -79.9], [40.478, -79.93], [40.464, -79.967], [40.452, -79.99], [40.4417, -80.0128]],
      [[40.12, -79.87], [40.2, -79.925], [40.27, -79.89], [40.3, -79.88], [40.35, -79.87], [40.39, -79.86], [40.405, -79.89], [40.405, -79.925], [40.414, -79.95], [40.428, -79.965], [40.433, -79.99], [40.4417, -80.0128]],
      [[40.4417, -80.0128], [40.45, -80.03], [40.475, -80.05], [40.495, -80.09], [40.52, -80.15], [40.545, -80.19], [40.565, -80.23], [40.6, -80.245], [40.69, -80.27], [40.68, -80.33], [40.65, -80.4]],
    ].map((r) => r.map((p) => geo(...p)));
    const PIT = geo(40.4915, -80.2329), AGC = geo(40.3544, -79.9302), FWQ = geo(40.2097, -79.8314);
    const airports = [
      { code: "PIT", at: PIT, runways: [[40.4899, -80.2479, 40.4889, -80.2092], [40.5023, -80.2712, 40.5014, -80.2334], [40.4867, -80.2519, 40.4856, -80.2106], [40.496, -80.2249, 40.4799, -80.2048]] },
      { code: "AGC", at: AGC, runways: [[40.3543, -79.9411, 40.3543, -79.9178], [40.3573, -79.9343, 40.3521, -79.9224]] },
      { code: "FWQ", at: FWQ },
    ];
    airports.forEach((a) => { a.runways = (a.runways || []).map((r) => [geo(r[0], r[1]), geo(r[2], r[3])]); });

    // Sample traffic: number, callsign, route, what it is, start, end, knots, altitudes, how far along
    const planes = [
      [1, "AAL1376", "PHL", "PIT", "American A321, Philadelphia to Pittsburgh", [19.6, 3.4], PIT, 270, 11000, 1500, 0.72],
      [2, "SWA1110", "BWI", "PIT", "Southwest 737, Baltimore to Pittsburgh", [12.6, 15.4], PIT, 290, 12500, 1500, 0.1],
      [3, "DAL1071", "ATL", "PIT", "Delta A321, Atlanta to Pittsburgh", [-6, 19], PIT, 280, 9800, 1500, 0.2],
      [4, "RPA3353", "PIT", "IND", "Republic E175, Pittsburgh to Indianapolis", PIT, [-16.5, 11.2], 250, 1500, 9500, 0.45],
      [5, "JBU1198", "PIT", "JFK", "JetBlue A320, Pittsburgh to New York", PIT, [19.4, -4.6], 320, 1500, 19000, 0.62],
      [6, "DLH441", "IAH", "FRA", "Lufthansa 747, Houston to Frankfurt", [-16, 11.8], [14, -14.1], 480, 37000, 37000, 0.86],
      [7, "N10033", "", "", "Cessna 172 at 3,500 ft", FWQ, AGC, 105, 3500, 3500, 0.35],
      [8, "N1311", "", "", "EC135 helicopter at 1,500 ft", [8.6, 6.4], [-4.2, 1.2], 120, 1500, 1500, 0.05],
      [9, "RCH871", "", "", "Air Force C-17 at 24,000 ft", [2.4, -19.7], [-19.2, -4.4], 420, 24000, 24000, 0.27],
      [10, "UAL1255", "DEN", "PIT", "United 737, Denver to Pittsburgh", [-9.6, -17.4], PIT, 260, 8100, 1500, 0.3],
    ].map(([n, call, from, to, what, a, b, kt, lo, hi, t]) => ({
      n, call, from, to, what, a, b, kt, lo, hi, t, wait: 0, dist: Math.hypot(b[0] - a[0], b[1] - a[1]), h: Math.atan2(b[1] - a[1], b[0] - a[0]), row: null, show: 0,
    }));

    let aim = (-158 * TAU) / 360, locked = null, next = null, hold = 0;
    const R = () => S.h / 2 - 9;
    const list = () => { const x = 2 * R() + 38; return S.w - x >= 200 ? { x, w: S.w - x } : null; };
    const mid = () => [list() ? R() + 4 : S.w / 2, S.h / 2 - 3];
    const order = () => {
      const up = planes.filter((p) => p.in);
      return [["In view", up.filter((p) => p.view)], ["In range", up.filter((p) => !p.view)]];
    };

    // The device's badge: a disc with a nose that points along the plane's track
    function badge(x, y, r, h, grow) {
      const side = Math.acos(1 / 1.8), g = (r + grow) / r;
      c.beginPath(); c.arc(x, y, r * g, h + side, h - side + TAU); c.lineTo(x + Math.cos(h) * r * 1.8 * g, y + Math.sin(h) * r * 1.8 * g); c.closePath();
    }
    function bold(str, x, y, color, align, size) {
      c.font = '700 ' + size + 'px "Open Sans", Helvetica, Arial, sans-serif';
      c.textAlign = align; c.textBaseline = "alphabetic"; c.fillStyle = color; c.fillText(str, x, y);
    }
    function arrow(x, y, dx, dy, color) { // small line arrow, centered on x, y
      c.strokeStyle = color; c.lineWidth = 1.2; c.lineCap = "round"; c.beginPath();
      c.moveTo(x - dx, y - dy); c.lineTo(x + dx, y + dy);
      c.moveTo(x + dx - (dx ? 2.6 : 2.4), y + dy - (dy ? Math.sign(dy) * 2.6 : 2.4)); c.lineTo(x + dx, y + dy);
      c.lineTo(x + dx - (dx ? 2.6 : -2.4), y + dy - (dy ? Math.sign(dy) * 2.6 : -2.4)); c.stroke();
    }

    function drawList(k, L) {
      const step = Math.min(27, (S.h - 26 - 58) / planes.length), x = L.x, end = L.x + L.w;
      const cols = { call: x + 30, route: x + Math.max(98, L.w * 0.44), fl: end - 12 };
      text(c, "#", x + 11, 12, k.quiet, "center", 11); text(c, "Callsign", cols.call, 12, k.quiet, "left", 11);
      text(c, "Route", cols.route, 12, k.quiet, "left", 11); text(c, "FL", cols.fl, 12, k.quiet, "right", 11);
      c.strokeStyle = k.line; c.lineWidth = 1; c.beginPath(); c.moveTo(x, 20.5); c.lineTo(end, 20.5); c.stroke();
      let y = 26;
      order().forEach(([name, group], g) => {
        if (!group.length) return;
        const color = g ? k.quiet : k.text;
        bold(name, x, y + 12, color, "left", 11.5); text(c, String(group.length), end, y + 12, k.quiet, "right", 11);
        y += 18;
        group.forEach((p) => { p.goal = y + step / 2; y += step; });
        y += 10;
      });
      planes.forEach((p) => {
        if (p.show < 0.02 || p.row === null || p.row > S.h - 6) return;
        c.globalAlpha = p.show;
        const cy = p.row, by = cy + 4.7, alt = p.lo + (p.hi - p.lo) * p.t;
        c.fillStyle = p === locked ? k.mark : p.view ? k.view : k.range; c.beginPath(); c.roundRect(x, cy - 8, 22, 16, 5); c.fill();
        bold(String(p.n), x + 11, cy + 4, k.on, "center", 11);
        bold(p.call, cols.call, by, k.text, "left", 13);
        if (p.from) {
          text(c, p.from, cols.route, by, k.text, "left", 13); const w = c.measureText(p.from).width;
          arrow(cols.route + w + 8, cy + 0.5, 4, 0, k.text); text(c, p.to, cols.route + w + 16, by, k.text, "left", 13);
        } else text(c, "—", cols.route, by, k.quiet, "left", 13);
        text(c, String(Math.round(alt / 100)).padStart(3, "0"), cols.fl, by, k.text, "right", 13);
        if (p.hi !== p.lo) arrow(end - 4, cy, 0, p.hi > p.lo ? -4 : 4, k.quiet);
        c.globalAlpha = 1;
      });
    }

    function move(dt) {
      const [cx, cy] = mid(), p = S.ptr;
      aim += p.inside && p.x < cx + R() + 12 ? turn(aim, Math.atan2(p.y - cy, p.x - cx)) * ease(dt, 8) : p.inside ? 0 : 0.1 * dt;
      let best = null, off = HALF;
      planes.forEach((q) => {
        if (q.wait > 0) { q.wait -= dt; q.in = q.view = false; return; }
        q.t += (q.kt / 3600) * HURRY * dt / q.dist;
        if (q.t >= 1) { q.t = 0; q.wait = 5; }
        q.x = q.a[0] + (q.b[0] - q.a[0]) * q.t; q.y = q.a[1] + (q.b[1] - q.a[1]) * q.t;
        q.in = q.wait <= 0 && Math.hypot(q.x, q.y) < NM;
        const o = Math.abs(turn(aim, Math.atan2(q.y, q.x)));
        q.view = q.in && o <= HALF;
        if (q.view && o < off) { off = o; best = q; }
      });
      // Like the sky view's lock-on: the plane you point at, once you've held on it for a moment
      if (best !== next) { next = best; hold = 0; }
      hold += dt;
      if (!locked || !locked.view || hold > 0.3) locked = best;
      planes.forEach((q) => {
        q.show += ((q.in ? 1 : 0) - q.show) * ease(dt, 8);
        if (q.goal !== undefined) q.row = q.row === null || q.show < 0.05 ? q.goal : q.row + (q.goal - q.row) * ease(dt, 12);
      });
    }
    move(0); planes.forEach((q) => { q.show = q.in ? 1 : 0; });

    return {
      resize() { planes.forEach((q) => { q.row = null; }); },
      step: move,
      draw() {
        const k = tones();
        const [cx, cy] = mid(), r = R(), s = r / NM, L = list(), xy = (p) => [cx + p[0] * s, cy + p[1] * s];
        c.lineCap = "butt"; c.lineJoin = "round";
        c.save(); c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fillStyle = k.scope; c.fill(); c.clip();
        c.strokeStyle = rgba(k.text, 0.13); c.lineWidth = 3.5; c.beginPath();
        rivers.forEach((v) => {
          const p = v.map(xy); c.moveTo(...p[0]);
          for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
          c.lineTo(...p[p.length - 1]);
        });
        c.stroke();
        const beam = c.createRadialGradient(cx, cy, 0, cx, cy, r);
        beam.addColorStop(0, rgba(k.text, 0.24)); beam.addColorStop(1, rgba(k.text, 0.04));
        c.fillStyle = beam; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, aim - HALF, aim + HALF); c.closePath(); c.fill();
        c.restore();

        // range rings, broken where their labels sit
        [[NM, NM + " nm", 1.5, 1, TAU / 4], [10, "10", 1, 0.45, TAU * 0.375], [5, "5", 1, 0.45, TAU * 0.375]].forEach(([nm, label, w, a, at]) => {
          c.font = '11px "Open Sans", Helvetica, Arial, sans-serif';
          const gap = Math.asin((c.measureText(label).width / 2 + 4) / (nm * s));
          c.strokeStyle = rgba(k.quiet, a); c.lineWidth = w; c.beginPath(); c.arc(cx, cy, nm * s, at + gap, at - gap + TAU); c.stroke();
          text(c, label, cx + Math.cos(at) * nm * s, cy + Math.sin(at) * nm * s + 4, k.quiet, "center", 11);
        });
        for (let i = 0; i < 72; i++) {
          if (Math.abs(i - 18) < 2) continue;
          const [l, a] = i % 6 === 0 ? [9, 0.85] : i % 2 === 0 ? [6, 0.6] : [3.5, 0.4], t = (i * TAU) / 72, o = r - 2.5;
          c.strokeStyle = rgba(k.quiet, a); c.lineWidth = 1.2; c.beginPath();
          c.moveTo(cx + Math.cos(t) * o, cy + Math.sin(t) * o); c.lineTo(cx + Math.cos(t) * (o - l), cy + Math.sin(t) * (o - l)); c.stroke();
        }
        [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]].forEach(([t, dx, dy]) => bold(t, cx + dx * (r - 22), cy + dy * (r - 22) + 4, dy < 0 ? k.text : k.quiet, "center", 11));

        airports.forEach((a) => {
          const [x, y] = xy(a.at); let low = y + 3;
          c.strokeStyle = rgba(k.quiet, 0.9); c.beginPath();
          if (a.runways.length) {
            c.lineWidth = 2.5; a.runways.forEach(([p, q]) => { const m = xy(p), n = xy(q); c.moveTo(...m); c.lineTo(...n); low = Math.max(low, m[1], n[1]); });
          } else { c.lineWidth = 1.5; c.arc(x, y, 3, 0, TAU); }
          c.stroke(); text(c, a.code, x, low + 13, k.quiet, "center", 10.5);
        });
        // you, pointing where the view points
        c.save(); c.translate(cx, cy); c.rotate(aim + Math.PI / 2); c.fillStyle = k.text;
        c.beginPath(); c.moveTo(0, -7); c.lineTo(6, 6); c.lineTo(0, 3); c.lineTo(-6, 6); c.closePath(); c.fill(); c.restore();

        planes.slice().sort((a, b) => (a === locked) - (b === locked)).forEach((p) => {
          if (!p.in) return;
          const [x, y] = xy([p.x, p.y]);
          c.fillStyle = p === locked ? k.mark : p.view ? k.view : k.range; badge(x, y, 9, p.h, 0); c.fill();
          bold(String(p.n), x, y + 3.9, k.on, "center", 10.5);
          if (p === locked) {
            c.strokeStyle = k.mark; c.lineWidth = 1.5; badge(x, y, 9, p.h, 4.5); c.stroke();
            if (!L) { // no room for the list: name the plane beside its badge
              const right = p.x > 0 ? x + 86 < S.w : x - 86 < 0, tx = x + (right ? 22 : -22);
              c.lineWidth = 3; c.strokeStyle = k.scope; c.font = '700 12px "Open Sans", Helvetica, Arial, sans-serif'; c.textAlign = right ? "left" : "right"; c.strokeText(p.call, tx, y + 4);
              bold(p.call, tx, y + 4, k.text, right ? "left" : "right", 12);
            }
          }
        });
        if (L) drawList(k, L);
      },
      // The question the device was built to answer: what's that plane?
      note() { return locked ? locked.what : "No planes in view"; },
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
