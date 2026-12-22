(function () {
  'use strict';

  const S = window.MechanicsSolver;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const state = {
    stressUnit: 'MPa',
    strainUnit: 'ue',
    rosetteType: 'rectangular',
    tauDown: true,
    lastStressRes: null,
    lastRosetteRes: null,
    draggingMohr: false,
  };

  function el(tag, attrs = {}, parent = null, text = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text !== null) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }

  function fmt(v, d = 2) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '—';
    const clean = Math.abs(v) < 1e-9 ? 0 : v;
    return clean.toFixed(d);
  }

  function clearSvg(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function addArrowMarker(defs, id, color) {
    const m = el('marker', {
      id, viewBox: '0 0 10 10', refX: '8.5', refY: '5',
      markerWidth: '6.5', markerHeight: '6.5', orient: 'auto-start-reverse',
    }, defs);
    el('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }, m);
  }

  function niceStep(range) {
    if (range <= 0 || !Number.isFinite(range)) return 10;
    const raw = range / 5;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const frac = raw / pow;
    if (frac <= 1.2) return pow;
    if (frac <= 2.5) return 2 * pow;
    if (frac <= 5.5) return 5 * pow;
    return 10 * pow;
  }

  /* ==================== TAB SWITCHING ==================== */
  function switchTab(tabId) {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const active = b.dataset.tab === tabId;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tabId}`);
    });
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  /* ==================== 2D STRESS VIEW ==================== */
  const stressEls = {
    sx: document.getElementById('sx'),
    sy: document.getElementById('sy'),
    txy: document.getElementById('txy'),
    theta: document.getElementById('theta'),
    thetaNum: document.getElementById('theta-num'),
    unit: document.getElementById('stress-unit'),
    tauDown: document.getElementById('tau-down-toggle'),
    error: document.getElementById('stress-error'),
    mohrSvg: document.getElementById('mohr-stress-svg'),
    elemSvg: document.getElementById('stress-element-svg'),
    tooltip: document.getElementById('mohr-tooltip'),
  };

  function getStressInputs() {
    return {
      sx: parseFloat(stressEls.sx.value),
      sy: parseFloat(stressEls.sy.value),
      txy: parseFloat(stressEls.txy.value),
      thetaDeg: parseFloat(stressEls.theta.value),
    };
  }

  function updateStress() {
    const unit = stressEls.unit.value;
    state.stressUnit = unit;
    state.tauDown = stressEls.tauDown.checked;
    document.querySelectorAll('.stress-unit-label').forEach((n) => (n.textContent = unit));

    try {
      const { sx, sy, txy, thetaDeg } = getStressInputs();
      const res = S.analyzeStress(sx, sy, txy, thetaDeg);
      state.lastStressRes = res;
      stressEls.error.classList.add('hidden');

      document.getElementById('out-s1').textContent = `${fmt(res.s1, 3)} ${unit}`;
      document.getElementById('out-s2').textContent = `${fmt(res.s2, 3)} ${unit}`;
      document.getElementById('out-tmax').textContent = `${fmt(res.tmaxInPlane, 3)} ${unit}`;
      document.getElementById('out-tmax-abs').textContent = `${fmt(res.tmaxAbs, 3)} ${unit}`;
      document.getElementById('out-vm').textContent = `von Mises σ_v = ${fmt(res.vonMises, 2)} ${unit}`;

      if (res.isHydrostatic) {
        document.getElementById('out-tp1').textContent = 'Indeterminate (all planes)';
        document.getElementById('out-tp2').textContent = 'Indeterminate (all planes)';
        document.getElementById('out-ts1').textContent = 'τ = 0 on all planes';
        document.getElementById('out-ts-pair').textContent = 'Undefined (R = 0)';
        document.getElementById('hydrostatic-badge').textContent = 'Hydrostatic State (R = 0)';
      } else {
        document.getElementById('out-tp1').textContent = `θ_p1 = ${fmt(res.thetaP1, 2)}° CCW`;
        document.getElementById('out-tp2').textContent = `θ_p2 = ${fmt(res.thetaP2, 2)}° CCW`;
        document.getElementById('out-ts1').textContent = `θ_s1 = ${fmt(res.thetaS1, 2)}° (+R)`;
        document.getElementById('out-ts-pair').textContent = `${fmt(res.thetaS1, 2)}° / ${fmt(res.thetaS2, 2)}°`;
        document.getElementById('hydrostatic-badge').textContent = 'General Plane Stress';
      }

      document.getElementById('out-avg').textContent = `${fmt(res.avg, 3)} ${unit}`;
      document.getElementById('out-r').textContent = `${fmt(res.R, 3)} ${unit}`;
      document.getElementById('out-sxp').textContent = `${fmt(res.sxp, 3)} ${unit}`;
      document.getElementById('out-syp').textContent = `${fmt(res.syp, 3)} ${unit}`;
      document.getElementById('out-txpyp').textContent = `${fmt(res.txpyp, 3)} ${unit}`;
      document.getElementById('out-i1').textContent = `${fmt(res.invariants.I1, 2)} ${unit} (Δ=${fmt(Math.abs(res.invariants.I1 - res.invariants.I1_rot), 5)})`;
      document.getElementById('out-i2').textContent = `${fmt(res.invariants.I2, 2)} ${unit}² (Δ=${fmt(Math.abs(res.invariants.I2 - res.invariants.I2_rot), 4)})`;
      document.getElementById('element-angle-badge').textContent = `θ = ${fmt(thetaDeg, 1)}° ${thetaDeg >= 0 ? 'CCW' : 'CW'}`;

      const twoT = 2 * thetaDeg;
      document.getElementById('stress-steps').textContent = [
        `σ_avg = (${fmt(sx, 2)} + ${fmt(sy, 2)}) / 2 = ${fmt(res.avg, 4)} ${unit}`,
        `Δ     = (${fmt(sx, 2)} − ${fmt(sy, 2)}) / 2 = ${fmt(res.diff, 4)} ${unit}`,
        `R     = √[(${fmt(res.diff, 4)})² + (${fmt(txy, 2)})²] = ${fmt(res.R, 4)} ${unit}`,
        `σ₁    = ${fmt(res.avg, 4)} + ${fmt(res.R, 4)} = ${fmt(res.s1, 4)} ${unit}`,
        `σ₂    = ${fmt(res.avg, 4)} − ${fmt(res.R, 4)} = ${fmt(res.s2, 4)} ${unit}`,
        `τ_max,in-plane = R = ${fmt(res.tmaxInPlane, 4)} ${unit}  |  τ_max,abs (σ₃=0) = ${fmt(res.tmaxAbs, 4)} ${unit}`,
        res.isHydrostatic
          ? `θ_p1  = Indeterminate (hydrostatic stress, R = 0)`
          : `θ_p1  = ½ · atan2(${fmt(txy, 2)}, ${fmt(res.diff, 4)}) = ${fmt(res.thetaP1, 4)}° (CCW from +x)`,
        `Plane θ = ${fmt(thetaDeg, 2)}° (2θ = ${fmt(twoT, 2)}°):`,
        `  σ_x′   = ${fmt(res.avg, 4)} + ${fmt(res.diff, 4)}·cos(${fmt(twoT, 1)}°) + ${fmt(txy, 2)}·sin(${fmt(twoT, 1)}°) = ${fmt(res.sxp, 4)} ${unit}`,
        `  σ_y′   = ${fmt(res.avg, 4)} − ${fmt(res.diff, 4)}·cos(${fmt(twoT, 1)}°) − ${fmt(txy, 2)}·sin(${fmt(twoT, 1)}°) = ${fmt(res.syp, 4)} ${unit}`,
        `  τ_x′y′ = −${fmt(res.diff, 4)}·sin(${fmt(twoT, 1)}°) + ${fmt(txy, 2)}·cos(${fmt(twoT, 1)}°) = ${fmt(res.txpyp, 4)} ${unit}`,
      ].join('\n');

      renderMohrCircle(stressEls.mohrSvg, {
        avg: res.avg,
        R: res.R,
        unit,
        hLabel: `σ (${unit})`,
        vLabel: state.tauDown ? `+τ down (${unit})` : `+τ up (${unit})`,
        tauSign: state.tauDown ? 1 : -1,
        points: [
          { id: 'X', x: res.input.sx, y: res.input.txy, color: '#38bdf8', label: `X (${fmt(res.input.sx, 1)}, ${fmt(res.input.txy, 1)})` },
          { id: 'Y', x: res.input.sy, y: -res.input.txy, color: '#c084fc', label: `Y (${fmt(res.input.sy, 1)}, ${fmt(-res.input.txy, 1)})` },
          { id: 'Xp', x: res.sxp, y: res.txpyp, color: '#fbbf24', label: `X′ (${fmt(res.sxp, 1)}, ${fmt(res.txpyp, 1)})`, draggable: true },
          { id: 'Yp', x: res.syp, y: -res.txpyp, color: '#f59e0b', label: `Y′ (${fmt(res.syp, 1)}, ${fmt(-res.txpyp, 1)})`, small: true },
        ],
        principals: { p1: res.s1, p2: res.s2, p1Name: 'σ₁', p2Name: 'σ₂' },
        thetaDeg: res.input.thetaDeg,
        thetaP1: res.thetaP1,
        refPair: [
          { x: res.input.sx, y: res.input.txy },
          { x: res.input.sy, y: -res.input.txy },
        ],
        rotPair: [
          { x: res.sxp, y: res.txpyp },
          { x: res.syp, y: -res.txpyp },
        ],
        showTooltip: true,
      });

      renderStressElement(stressEls.elemSvg, res, unit);
    } catch (err) {
      stressEls.error.textContent = err.message;
      stressEls.error.classList.remove('hidden');
    }
  }

  // Generic crisp Mohr's circle renderer (used for BOTH Stress and Strain circles)
  function renderMohrCircle(svg, opts) {
    clearSvg(svg);
    const W = svg.viewBox.baseVal.width || 460;
    const H = svg.viewBox.baseVal.height || 400;
    const padL = 48, padR = 34, padT = 34, padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const cxBox = padL + plotW / 2;
    const cyBox = padT + plotH / 2;

    const minDataX = Math.min(0, opts.avg - opts.R);
    const maxDataX = Math.max(0, opts.avg + opts.R);
    const spanX = Math.max(maxDataX - minDataX, 20);
    const spanY = Math.max(2 * opts.R, 20);
    const scale = 0.78 * Math.min(plotW / spanX, plotH / spanY);
    const midDataX = 0.5 * (minDataX + maxDataX);

    const toSvgX = (val) => cxBox + (val - midDataX) * scale;
    const toSvgY = (val) => cyBox + (opts.tauSign * val) * scale;

    // Store geometry for drag-to-rotate
    if (opts.showTooltip) {
      svg._mohrGeom = {
        centerX: toSvgX(opts.avg),
        centerY: cyBox,
        scale,
        tauSign: opts.tauSign,
        refPoint: opts.refPair ? opts.refPair[0] : null,
        avg: opts.avg,
      };
    }

    // Background grid
    const gridG = el('g', { opacity: '0.28' }, svg);
    const step = niceStep(Math.max(plotW, plotH) / scale);
    const xStart = Math.floor((midDataX - plotW / (2 * scale)) / step) * step;
    const xEnd = Math.ceil((midDataX + plotW / (2 * scale)) / step) * step;
    for (let x = xStart; x <= xEnd; x += step) {
      const sx = toSvgX(x);
      if (sx < padL - 2 || sx > W - padR + 2) continue;
      el('line', { x1: sx, y1: padT, x2: sx, y2: H - padB, stroke: '#64748b', 'stroke-width': 0.8 }, gridG);
      el('text', {
        x: sx, y: H - padB + 15, fill: '#94a3b8', 'font-size': 10,
        'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace',
      }, svg, Number(x.toPrecision(4)).toString());
    }
    const yHalf = plotH / (2 * scale);
    const yStart = Math.floor(-yHalf / step) * step;
    const yEnd = Math.ceil(yHalf / step) * step;
    for (let y = yStart; y <= yEnd; y += step) {
      const sy = toSvgY(y);
      if (sy < padT - 2 || sy > H - padB + 2) continue;
      el('line', { x1: padL, y1: sy, x2: W - padR, y2: sy, stroke: '#64748b', 'stroke-width': 0.8 }, gridG);
      if (Math.abs(y) > 1e-9) {
        el('text', {
          x: padL - 6, y: sy + 3.5, fill: '#94a3b8', 'font-size': 10,
          'text-anchor': 'end', 'font-family': 'ui-monospace, monospace',
        }, svg, Number(y.toPrecision(4)).toString());
      }
    }

    // Main axes
    const originX = Math.max(padL, Math.min(W - padR, toSvgX(0)));
    el('line', { x1: padL, y1: cyBox, x2: W - padR, y2: cyBox, stroke: '#cbd5e1', 'stroke-width': 1.4 }, svg);
    el('line', { x1: originX, y1: padT, x2: originX, y2: H - padB, stroke: '#cbd5e1', 'stroke-width': 1.4 }, svg);

    // Axis labels & sign direction arrow
    el('text', { x: W - padR, y: cyBox - 8, fill: '#f1f5f9', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'end' }, svg, opts.hLabel);
    const vyPos = opts.tauSign > 0 ? H - padB - 6 : padT + 14;
    el('text', { x: originX + 8, y: vyPos, fill: '#f1f5f9', 'font-size': 11, 'font-weight': 700 }, svg, opts.vLabel);

    // Circle
    const cx = toSvgX(opts.avg);
    const rPx = Math.max(0, opts.R * scale);
    if (rPx > 1) {
      el('circle', {
        cx, cy: cyBox, r: rPx,
        fill: 'rgba(56, 189, 248, 0.06)',
        stroke: '#38bdf8', 'stroke-width': 2.2,
      }, svg);
    }

    // Angle arc 2*theta from X to X'
    if (opts.refPair && opts.rotPair && rPx > 18 && Math.abs(opts.thetaDeg) > 0.2) {
      const a0 = Math.atan2(opts.tauSign * opts.refPair[0].y, opts.refPair[0].x - opts.avg);
      const twoThetaSvg = -opts.tauSign * 2 * opts.thetaDeg * Math.PI / 180;
      const a1 = a0 + twoThetaSvg;
      const arcR = Math.min(34, rPx * 0.42);
      const sx0 = cx + arcR * Math.cos(a0);
      const sy0 = cyBox + arcR * Math.sin(a0);
      const sx1 = cx + arcR * Math.cos(a1);
      const sy1 = cyBox + arcR * Math.sin(a1);
      const largeArc = Math.abs(2 * opts.thetaDeg) > 180 ? 1 : 0;
      const sweep = twoThetaSvg >= 0 ? 1 : 0;
      el('path', {
        d: `M ${sx0} ${sy0} A ${arcR} ${arcR} 0 ${largeArc} ${sweep} ${sx1} ${sy1}`,
        fill: 'none', stroke: '#fbbf24', 'stroke-width': 1.8, 'stroke-dasharray': '3,2',
      }, svg);
      const am = a0 + twoThetaSvg / 2;
      el('text', {
        x: cx + (arcR + 14) * Math.cos(am),
        y: cyBox + (arcR + 14) * Math.sin(am) + 3,
        fill: '#fbbf24', 'font-size': 10, 'font-family': 'ui-monospace, monospace', 'text-anchor': 'middle',
      }, svg, `2θ=${fmt(2 * opts.thetaDeg, 0)}°`);
    }

    // Reference diameter (X - Y)
    if (opts.refPair) {
      el('line', {
        x1: toSvgX(opts.refPair[0].x), y1: toSvgY(opts.refPair[0].y),
        x2: toSvgX(opts.refPair[1].x), y2: toSvgY(opts.refPair[1].y),
        stroke: '#64748b', 'stroke-width': 1.5, 'stroke-dasharray': '5,4',
      }, svg);
    }

    // Rotated diameter (X' - Y')
    if (opts.rotPair) {
      el('line', {
        x1: toSvgX(opts.rotPair[0].x), y1: toSvgY(opts.rotPair[0].y),
        x2: toSvgX(opts.rotPair[1].x), y2: toSvgY(opts.rotPair[1].y),
        stroke: '#fbbf24', 'stroke-width': 2.0,
      }, svg);
    }

    // Inscribed triangle for strain rosette gauges
    if (opts.connectPolygon && opts.points.length === 3) {
      const pts = opts.points.map((p) => `${toSvgX(p.x)},${toSvgY(p.y)}`).join(' ');
      el('polygon', {
        points: pts, fill: 'rgba(251, 191, 36, 0.08)',
        stroke: '#fbbf24', 'stroke-width': 1.3, 'stroke-dasharray': '4,3',
      }, svg);
    }

    // Center C
    el('circle', { cx, cy: cyBox, r: 3.8, fill: '#94a3b8' }, svg);
    el('text', {
      x: cx, y: cyBox + 14, fill: '#cbd5e1', 'font-size': 10,
      'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace',
    }, svg, `C(${fmt(opts.avg, 1)})`);

    // Principal markers
    if (opts.principals) {
      const p1x = toSvgX(opts.principals.p1);
      const p2x = toSvgX(opts.principals.p2);
      el('circle', { cx: p1x, cy: cyBox, r: 4.8, fill: '#f87171', stroke: '#0f172a', 'stroke-width': 1.2 }, svg);
      el('text', { x: p1x + 6, y: cyBox - 8, fill: '#fca5a5', 'font-size': 10, 'font-weight': 700 }, svg, opts.principals.p1Name);
      el('circle', { cx: p2x, cy: cyBox, r: 4.8, fill: '#60a5fa', stroke: '#0f172a', 'stroke-width': 1.2 }, svg);
      el('text', { x: p2x - 6, y: cyBox - 8, fill: '#93c5fd', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'end' }, svg, opts.principals.p2Name);
    }

    // Max shear points (stress circle)
    if (opts.showTooltip && rPx > 4) {
      const sTop = cyBox + rPx;
      const sBot = cyBox - rPx;
      el('circle', { cx, cy: sTop, r: 3.8, fill: '#34d399' }, svg);
      el('circle', { cx, cy: sBot, r: 3.8, fill: '#34d399' }, svg);
      el('text', {
        x: cx, y: sTop + 13, fill: '#6ee7b7', 'font-size': 9.5, 'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace',
      }, svg, `τ_max=${fmt(opts.R, 1)}`);
    }

    // Key points
    opts.points.forEach((p) => {
      const px = toSvgX(p.x);
      const py = toSvgY(p.y);
      const c = el('circle', {
        cx: px, cy: py, r: p.draggable ? 7 : (p.small ? 4.5 : 5.5),
        fill: p.color, stroke: '#0f172a', 'stroke-width': 1.5,
        style: p.draggable ? 'cursor:grab;' : '',
      }, svg);
      if (opts.showTooltip) {
        c.addEventListener('pointerenter', (ev) => {
          stressEls.tooltip.textContent = `${p.label} ${opts.unit}`;
          stressEls.tooltip.classList.remove('hidden');
          const rect = svg.parentElement.getBoundingClientRect();
          stressEls.tooltip.style.left = `${Math.min(rect.width - 140, Math.max(6, ev.clientX - rect.left + 10))}px`;
          stressEls.tooltip.style.top = `${Math.max(6, ev.clientY - rect.top - 28)}px`;
        });
        c.addEventListener('pointerleave', () => stressEls.tooltip.classList.add('hidden'));
      }
      const dxLabel = px >= cx ? 9 : -9;
      const anchor = px >= cx ? 'start' : 'end';
      const dyLabel = py >= cyBox ? 13 : -7;
      el('text', {
        x: px + dxLabel, y: py + dyLabel, fill: p.color,
        'font-size': 10.5, 'font-weight': 700, 'text-anchor': anchor,
        'font-family': 'ui-monospace, monospace',
      }, svg, p.id);
    });

    // Direction tag in corner
    el('text', { x: padL + 4, y: 18, fill: '#94a3b8', 'font-size': 10, 'font-family': 'ui-monospace, monospace' },
      svg, opts.tauSign > 0 ? '↻ +θ CCW on element = +2θ CCW on circle' : 'Convention: +τ plotted upward');
  }

  // Interactive drag on Mohr's Circle
  function updateAngleFromPointer(ev) {
    const geom = stressEls.mohrSvg._mohrGeom;
    if (!geom || !geom.refPoint) return;
    const rect = stressEls.mohrSvg.getBoundingClientRect();
    const vb = stressEls.mohrSvg.viewBox.baseVal;
    const mx = (ev.clientX - rect.left) * (vb.width / rect.width);
    const my = (ev.clientY - rect.top) * (vb.height / rect.height);
    const dx = mx - geom.centerX;
    const dy = my - geom.centerY;
    if (Math.hypot(dx, dy) < 8) return;

    const phiRef = Math.atan2(-geom.tauSign * geom.refPoint.y, geom.refPoint.x - geom.avg);
    const phiMouse = Math.atan2(-dy, dx);
    const twoThetaDeg = (phiMouse - phiRef) * 180 / Math.PI * geom.tauSign;
    let thetaDeg = S.normalizeAngle180(0.5 * twoThetaDeg);
    thetaDeg = Math.round(thetaDeg * 2) / 2;
    stressEls.theta.value = thetaDeg;
    stressEls.thetaNum.value = thetaDeg;
    updateStress();
  }

  stressEls.mohrSvg.addEventListener('pointerdown', (ev) => {
    state.draggingMohr = true;
    stressEls.mohrSvg.setPointerCapture(ev.pointerId);
    updateAngleFromPointer(ev);
  });
  stressEls.mohrSvg.addEventListener('pointermove', (ev) => {
    if (!state.draggingMohr) return;
    updateAngleFromPointer(ev);
  });
  ['pointerup', 'pointercancel'].forEach((t) => {
    stressEls.mohrSvg.addEventListener(t, () => { state.draggingMohr = false; });
  });

  // Rotated stress element SVG renderer
  function renderStressElement(svg, res, unit) {
    clearSvg(svg);
    const defs = el('defs', {}, svg);
    addArrowMarker(defs, 'arr-tens', '#f87171');
    addArrowMarker(defs, 'arr-comp', '#60a5fa');
    addArrowMarker(defs, 'arr-shear', '#fbbf24');
    addArrowMarker(defs, 'arr-axis', '#94a3b8');

    const cx = 210, cy = 200;
    const half = 56;
    const maxMag = Math.max(Math.abs(res.sxp), Math.abs(res.syp), Math.abs(res.txpyp), res.R, 1);
    const lenScale = (v) => 18 + 38 * Math.min(1, Math.abs(v) / maxMag);

    // Reference x, y axes (dashed)
    el('line', { x1: 42, y1: cy, x2: 378, y2: cy, stroke: '#475569', 'stroke-width': 1.2, 'stroke-dasharray': '5,4', 'marker-end': 'url(#arr-axis)' }, svg);
    el('line', { x1: cx, y1: 356, x2: cx, y2: 42, stroke: '#475569', 'stroke-width': 1.2, 'stroke-dasharray': '5,4', 'marker-end': 'url(#arr-axis)' }, svg);
    el('text', { x: 384, y: cy + 4, fill: '#94a3b8', 'font-size': 12, 'font-family': 'ui-monospace, monospace' }, svg, 'x');
    el('text', { x: cx + 6, y: 38, fill: '#94a3b8', 'font-size': 12, 'font-family': 'ui-monospace, monospace' }, svg, 'y');

    // Angle arc theta from +x to +x'
    const th = res.input.thetaDeg;
    if (Math.abs(th) > 0.3) {
      const arcR = 96;
      const rad = -th * Math.PI / 180; // SVG y is downward
      const ax = cx + arcR * Math.cos(rad);
      const ay = cy + arcR * Math.sin(rad);
      const sweep = th > 0 ? 0 : 1;
      const large = Math.abs(th) > 180 ? 1 : 0;
      el('path', {
        d: `M ${cx + arcR} ${cy} A ${arcR} ${arcR} 0 ${large} ${sweep} ${ax} ${ay}`,
        fill: 'none', stroke: '#38bdf8', 'stroke-width': 2,
      }, svg);
      const midRad = -0.5 * th * Math.PI / 180;
      el('text', {
        x: cx + (arcR + 18) * Math.cos(midRad),
        y: cy + (arcR + 18) * Math.sin(midRad) + 4,
        fill: '#38bdf8', 'font-size': 11, 'font-weight': 700,
        'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace',
      }, svg, `θ=${fmt(th, 1)}°`);
    }

    // Rotated group (SVG rotate is CW for positive degrees, so negate for CCW)
    const g = el('g', { transform: `translate(${cx}, ${cy}) rotate(${-th})` }, svg);

    // Local rotated axes x', y'
    el('line', { x1: -120, y1: 0, x2: 145, y2: 0, stroke: '#38bdf8', 'stroke-width': 1, opacity: '0.5', 'stroke-dasharray': '3,3' }, g);
    el('line', { x1: 0, y1: 120, x2: 0, y2: -145, stroke: '#38bdf8', 'stroke-width': 1, opacity: '0.5', 'stroke-dasharray': '3,3' }, g);
    el('text', { x: 150, y: 4, fill: '#38bdf8', 'font-size': 11, 'font-weight': 700 }, g, "x′");
    el('text', { x: 5, y: -148, fill: '#38bdf8', 'font-size': 11, 'font-weight': 700 }, g, "y′");

    // Stress element square
    el('rect', {
      x: -half, y: -half, width: 2 * half, height: 2 * half,
      fill: 'rgba(56, 189, 248, 0.14)', stroke: '#e2e8f0', 'stroke-width': 2.2,
    }, g);

    // Normal stress sigma_x' on +x' (right) and -x' (left) faces
    if (Math.abs(res.sxp) > 1e-6) {
      const L = lenScale(res.sxp);
      const isT = res.sxp > 0;
      const col = isT ? '#f87171' : '#60a5fa';
      const mk = isT ? 'url(#arr-tens)' : 'url(#arr-comp)';
      if (isT) {
        el('line', { x1: half + 2, y1: 0, x2: half + L, y2: 0, stroke: col, 'stroke-width': 2.6, 'marker-end': mk }, g);
        el('line', { x1: -half - 2, y1: 0, x2: -half - L, y2: 0, stroke: col, 'stroke-width': 2.6, 'marker-end': mk }, g);
      } else {
        el('line', { x1: half + L, y1: 0, x2: half + 2, y2: 0, stroke: col, 'stroke-width': 2.6, 'marker-end': mk }, g);
        el('line', { x1: -half - L, y1: 0, x2: -half - 2, y2: 0, stroke: col, 'stroke-width': 2.6, 'marker-end': mk }, g);
      }
      el('text', {
        x: half + L + 6, y: -6, fill: col, 'font-size': 10.5, 'font-weight': 700, 'font-family': 'ui-monospace, monospace',
        transform: `rotate(${th}, ${half + L + 6}, -6)`,
      }, g, `${fmt(res.sxp, 1)}`);
    }

    // Normal stress sigma_y' on +y' (top, y=-half) and -y' (bottom, y=+half)
    if (Math.abs(res.syp) > 1e-6) {
      const L = lenScale(res.syp);
      const isT = res.syp > 0;
      const col = isT ? '#f87171' : '#60a5fa';
      const mk = isT ? 'url(#arr-tens)' : 'url(#arr-comp)';
      if (isT) {
        el('line', { x1: 0, y1: -half - 2, x2: 0, y2: -half - L, stroke: col, 'stroke-width': 2.6, 'marker-end': mk }, g);
        el('line', { x1: 0, y1: half + 2, x2: 0, y2: half + L, stroke: col, 'stroke-width': 2.6, 'marker-end': mk }, g);
      } else {
        el('line', { x1: 0, y1: -half - L, x2: 0, y2: -half - 2, stroke: col, 'stroke-width': 2.6, 'marker-end': mk }, g);
        el('line', { x1: 0, y1: half + L, x2: 0, y2: half + 2, stroke: col, 'stroke-width': 2.6, 'marker-end': mk }, g);
      }
      el('text', {
        x: 8, y: -half - L - 6, fill: col, 'font-size': 10.5, 'font-weight': 700, 'font-family': 'ui-monospace, monospace',
        transform: `rotate(${th}, 8, ${-half - L - 6})`,
      }, g, `${fmt(res.syp, 1)}`);
    }

    // Shear stress tau_x'y' on all 4 faces
    if (Math.abs(res.txpyp) > 1e-4) {
      const sgn = res.txpyp > 0 ? 1 : -1;
      const offset = half + 9;
      const span = 34;
      const mk = 'url(#arr-shear)';
      // Right face (+x'): +tau acts UP (+y' => SVG y-)
      el('line', { x1: offset, y1: sgn * span, x2: offset, y2: -sgn * span, stroke: '#fbbf24', 'stroke-width': 2.2, 'marker-end': mk }, g);
      // Left face (-x'): +tau acts DOWN (SVG y+)
      el('line', { x1: -offset, y1: -sgn * span, x2: -offset, y2: sgn * span, stroke: '#fbbf24', 'stroke-width': 2.2, 'marker-end': mk }, g);
      // Top face (+y'): +tau acts RIGHT (SVG x+)
      el('line', { x1: -sgn * span, y1: -offset, x2: sgn * span, y2: -offset, stroke: '#fbbf24', 'stroke-width': 2.2, 'marker-end': mk }, g);
      // Bottom face (-y'): +tau acts LEFT (SVG x-)
      el('line', { x1: sgn * span, y1: offset, x2: -sgn * span, y2: offset, stroke: '#fbbf24', 'stroke-width': 2.2, 'marker-end': mk }, g);
      // Readable shear label near +x' face
      el('text', {
        x: offset + 8, y: -sgn * 26, fill: '#fbbf24', 'font-size': 10, 'font-weight': 700,
        'font-family': 'ui-monospace, monospace',
        transform: `rotate(${th}, ${offset + 8}, ${-sgn * 26})`,
      }, g, `τ=${fmt(res.txpyp, 1)}`);
    }

    // Bottom readout strip inside SVG
    el('rect', { x: 14, y: 364, width: 392, height: 26, rx: 6, fill: 'rgba(15, 23, 42, 0.85)', stroke: '#334155' }, svg);
    el('text', {
      x: 210, y: 381, fill: '#e2e8f0', 'font-size': 10.5,
      'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace',
    }, svg, `σ_x′=${fmt(res.sxp, 1)}  σ_y′=${fmt(res.syp, 1)}  τ_x′y′=${fmt(res.txpyp, 1)} ${unit}`);
  }

  // Wire stress input events
  [stressEls.sx, stressEls.sy, stressEls.txy, stressEls.unit, stressEls.tauDown].forEach((n) => {
    n.addEventListener('input', updateStress);
    n.addEventListener('change', updateStress);
  });
  stressEls.theta.addEventListener('input', () => {
    stressEls.thetaNum.value = stressEls.theta.value;
    updateStress();
  });
  stressEls.thetaNum.addEventListener('input', () => {
    const v = parseFloat(stressEls.thetaNum.value);
    if (Number.isFinite(v)) {
      stressEls.theta.value = Math.max(-180, Math.min(180, v));
      updateStress();
    }
  });

  function setTheta(val) {
    if (val === null || val === undefined) return;
    const rounded = Number(val.toFixed(2));
    stressEls.theta.value = rounded;
    stressEls.thetaNum.value = rounded;
    updateStress();
  }
  document.getElementById('snap-0').addEventListener('click', () => setTheta(0));
  document.getElementById('snap-p1').addEventListener('click', () => setTheta(state.lastStressRes?.thetaP1));
  document.getElementById('snap-p2').addEventListener('click', () => setTheta(state.lastStressRes?.thetaP2));
  document.getElementById('snap-s1').addEventListener('click', () => setTheta(state.lastStressRes?.thetaS1));
  document.getElementById('snap-s2').addEventListener('click', () => setTheta(state.lastStressRes?.thetaS2));

  function loadStressPreset(id) {
    if (id === 'hydrostatic') {
      stressEls.sx.value = 60;
      stressEls.sy.value = 60;
      stressEls.txy.value = 0;
      stressEls.theta.value = 30;
      stressEls.thetaNum.value = 30;
    } else {
      const sc = S.VALIDATION_SCENARIOS.find((x) => x.id === id);
      if (!sc) return;
      stressEls.unit.value = sc.unit || 'MPa';
      stressEls.sx.value = sc.inputs.sx;
      stressEls.sy.value = sc.inputs.sy;
      stressEls.txy.value = sc.inputs.txy;
      stressEls.theta.value = sc.inputs.thetaDeg;
      stressEls.thetaNum.value = sc.inputs.thetaDeg;
    }
    updateStress();
  }

  document.querySelectorAll('[data-stress-preset]').forEach((b) => {
    b.addEventListener('click', () => loadStressPreset(b.dataset.stressPreset));
  });

  /* ==================== TAB 2: STRAIN ROSETTE ==================== */
  const rosEls = {
    unit: document.getElementById('strain-unit'),
    ea: document.getElementById('ea'),
    eb: document.getElementById('eb'),
    ec: document.getElementById('ec'),
    ebLabel: document.getElementById('eb-label'),
    ecLabel: document.getElementById('ec-label'),
    mat: document.getElementById('material-preset'),
    E: document.getElementById('young-e'),
    nu: document.getElementById('poisson-nu'),
    error: document.getElementById('rosette-error'),
    diagSvg: document.getElementById('rosette-diagram-svg'),
    mohrSvg: document.getElementById('mohr-strain-svg'),
  };

  function setRosetteType(kind) {
    state.rosetteType = kind;
    document.querySelectorAll('[data-rosette]').forEach((b) => {
      b.classList.toggle('active', b.dataset.rosette === kind);
    });
    if (kind === 'rectangular') {
      rosEls.ebLabel.innerHTML = 'Gauge b Strain ε<sub>b</sub> <span class="hint">(at 45°)</span>';
      rosEls.ecLabel.innerHTML = 'Gauge c Strain ε<sub>c</sub> <span class="hint">(at 90°)</span>';
      document.getElementById('rosette-badge').textContent = '0° / 45° / 90°';
    } else {
      rosEls.ebLabel.innerHTML = 'Gauge b Strain ε<sub>b</sub> <span class="hint">(at 60°)</span>';
      rosEls.ecLabel.innerHTML = 'Gauge c Strain ε<sub>c</sub> <span class="hint">(at 120°)</span>';
      document.getElementById('rosette-badge').textContent = '0° / 60° / 120°';
    }
    updateRosette();
  }

  document.querySelectorAll('[data-rosette]').forEach((b) => {
    b.addEventListener('click', () => setRosetteType(b.dataset.rosette));
  });

  rosEls.mat.addEventListener('change', () => {
    const m = S.MATERIALS[rosEls.mat.value];
    if (m) {
      rosEls.E.value = m.E_GPa;
      rosEls.nu.value = m.nu;
      updateRosette();
    }
  });
  [rosEls.E, rosEls.nu].forEach((n) => {
    n.addEventListener('input', () => {
      rosEls.mat.value = 'custom';
      updateRosette();
    });
  });

  function updateRosette() {
    const u = rosEls.unit.value;
    state.strainUnit = u;
    const toMicro = u === 'ue' ? 1 : 1e6;
    const unitLabel = u === 'ue' ? 'με' : 'm/m';
    document.querySelectorAll('.strain-unit-label').forEach((n) => (n.textContent = unitLabel));

    try {
      const ea = parseFloat(rosEls.ea.value) * toMicro;
      const eb = parseFloat(rosEls.eb.value) * toMicro;
      const ec = parseFloat(rosEls.ec.value) * toMicro;
      const E_GPa = parseFloat(rosEls.E.value);
      const nu = parseFloat(rosEls.nu.value);

      const res = S.analyzeRosette(state.rosetteType, ea, eb, ec, E_GPa, nu);
      state.lastRosetteRes = res;
      rosEls.error.classList.add('hidden');

      document.getElementById('rout-e1').textContent = `${fmt(res.e1, 2)} με`;
      document.getElementById('rout-e2').textContent = `${fmt(res.e2, 2)} με`;
      document.getElementById('rout-tp1').textContent = res.thetaP1 === null ? 'Indeterminate' : `θ_p1 = ${fmt(res.thetaP1, 2)}° CCW`;
      document.getElementById('rout-tp2').textContent = res.thetaP2 === null ? 'Indeterminate' : `θ_p2 = ${fmt(res.thetaP2, 2)}° CCW`;

      document.getElementById('rout-s1').textContent = `${fmt(res.stressMPa.s1, 3)} MPa`;
      document.getElementById('rout-s2').textContent = `${fmt(res.stressMPa.s2, 3)} MPa`;
      document.getElementById('rout-vm').textContent = `von Mises = ${fmt(res.stressMPa.vonMises, 2)} MPa`;
      document.getElementById('rout-tmax').textContent = `τ_max = ${fmt(res.stressMPa.tmaxInPlane, 2)} MPa`;

      document.getElementById('rout-ex').textContent = `${fmt(res.ex, 2)} με`;
      document.getElementById('rout-ey').textContent = `${fmt(res.ey, 2)} με`;
      document.getElementById('rout-gxy').textContent = `${fmt(res.gxy, 2)} με`;
      document.getElementById('rout-exy').textContent = `${fmt(res.exy, 2)} με`;
      document.getElementById('rout-gmax').textContent = `${fmt(res.gammaMaxInPlane, 2)} με`;
      document.getElementById('rout-ez').textContent = `${fmt(res.ez, 2)} με`;
      document.getElementById('rout-sxy').textContent = `(${fmt(res.stressMPa.sx, 2)}, ${fmt(res.stressMPa.sy, 2)}, ${fmt(res.stressMPa.txy, 2)}) MPa`;
      document.getElementById('rout-g').textContent = `${fmt(res.G_GPa, 2)} GPa`;

      const eqLines = state.rosetteType === 'rectangular'
        ? [
            `Rectangular Rosette (0°, 45°, 90°):`,
            `  ε_x  = ε_a = ${fmt(res.ex, 4)} με`,
            `  ε_y  = ε_c = ${fmt(res.ey, 4)} με`,
            `  γ_xy = 2ε_b − (ε_a + ε_c) = 2(${fmt(eb, 2)}) − (${fmt(ea, 2)} + ${fmt(ec, 2)}) = ${fmt(res.gxy, 4)} με`,
          ]
        : [
            `Delta Rosette (0°, 60°, 120°):`,
            `  ε_x  = ε_a = ${fmt(res.ex, 4)} με`,
            `  ε_y  = (2ε_b + 2ε_c − ε_a) / 3 = ${fmt(res.ey, 4)} με`,
            `  γ_xy = (2/√3)·(ε_b − ε_c) = (2/√3)·(${fmt(eb, 2)} − ${fmt(ec, 2)}) = ${fmt(res.gxy, 4)} με`,
          ];
      eqLines.push(
        `Principal Strains & Shear Strain:`,
        `  ε_avg = ${fmt(res.avgE, 4)} με,  R_ε = ${fmt(res.Re, 4)} με`,
        `  ε₁ = ${fmt(res.e1, 4)} με,  ε₂ = ${fmt(res.e2, 4)} με,  γ_max = ${fmt(res.gammaMaxInPlane, 4)} με`,
        `  θ_p1 = ${res.thetaP1 === null ? 'Indeterminate' : fmt(res.thetaP1, 4) + '° CCW'}`,
        `Hooke's Law (Plane Stress, E = ${E_GPa} GPa, ν = ${nu}, G = ${fmt(res.G_GPa, 3)} GPa):`,
        `  σ₁ = E/(1−ν²)·(ε₁ + νε₂) = ${fmt(res.stressMPa.s1, 4)} MPa`,
        `  σ₂ = E/(1−ν²)·(ε₂ + νε₁) = ${fmt(res.stressMPa.s2, 4)} MPa`,
        `  σ_x = ${fmt(res.stressMPa.sx, 4)} MPa,  σ_y = ${fmt(res.stressMPa.sy, 4)} MPa,  τ_xy = ${fmt(res.stressMPa.txy, 4)} MPa`,
        `  ε_z = −[ν/(1−ν)]·(ε_x + ε_y) = ${fmt(res.ez, 4)} με`,
      );
      document.getElementById('rosette-steps').textContent = eqLines.join('\n');

      renderRosetteDiagram(rosEls.diagSvg, res);
      renderMohrCircle(rosEls.mohrSvg, {
        avg: res.avgE,
        R: res.Re,
        unit: 'με',
        hLabel: 'ε (με)',
        vLabel: '+γ/2 down (με)',
        tauSign: 1,
        points: [
          { id: `a (${res.angles[0]}°)`, x: res.gauges[0].recomputed, y: res.gauges[0].halfShear, color: '#38bdf8' },
          { id: `b (${res.angles[1]}°)`, x: res.gauges[1].recomputed, y: res.gauges[1].halfShear, color: '#fbbf24' },
          { id: `c (${res.angles[2]}°)`, x: res.gauges[2].recomputed, y: res.gauges[2].halfShear, color: '#c084fc' },
        ],
        principals: { p1: res.e1, p2: res.e2, p1Name: 'ε₁', p2Name: 'ε₂' },
        connectPolygon: true,
        thetaDeg: 0,
        showTooltip: false,
      });
    } catch (err) {
      rosEls.error.textContent = err.message;
      rosEls.error.classList.remove('hidden');
    }
  }

  function renderRosetteDiagram(svg, res) {
    clearSvg(svg);
    const cx = 200, cy = 220;
    const armLen = 112;

    // Reference axes
    el('line', { x1: 42, y1: cy, x2: 375, y2: cy, stroke: '#475569', 'stroke-width': 1, 'stroke-dasharray': '4,4' }, svg);
    el('line', { x1: cx, y1: 310, x2: cx, y2: 40, stroke: '#475569', 'stroke-width': 1, 'stroke-dasharray': '4,4' }, svg);
    el('text', { x: 382, y: cy + 4, fill: '#94a3b8', 'font-size': 11 }, svg, '+x');
    el('text', { x: cx + 6, y: 38, fill: '#94a3b8', 'font-size': 11 }, svg, '+y');

    // Principal axis dashed overlay
    if (res.thetaP1 !== null) {
      const r = -res.thetaP1 * Math.PI / 180;
      const px = 148 * Math.cos(r);
      const py = 148 * Math.sin(r);
      el('line', { x1: cx - px * 0.4, y1: cy - py * 0.4, x2: cx + px, y2: cy + py, stroke: '#f87171', 'stroke-width': 1.5, 'stroke-dasharray': '6,4' }, svg);
      el('text', {
        x: cx + px * 1.07, y: cy + py * 1.07 + 4,
        fill: '#fca5a5', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace',
      }, svg, `ε₁ (${fmt(res.thetaP1, 1)}°)`);
    }

    // Draw the 3 strain gauges radiating from center hub
    res.gauges.forEach((g) => {
      const r = -g.angleDeg * Math.PI / 180;
      const col = g.measured >= 0 ? '#f87171' : '#60a5fa';
      const gx = el('g', { transform: `translate(${cx}, ${cy}) rotate(${-g.angleDeg})` }, svg);
      // Backing carrier foil
      el('rect', { x: 20, y: -14, width: armLen - 20, height: 28, rx: 5, fill: 'rgba(15, 23, 42, 0.9)', stroke: col, 'stroke-width': 2 }, gx);
      // Serpentine grid lines
      for (let i = 0; i < 4; i++) {
        const yy = -8 + i * 5.3;
        el('line', { x1: 28, y1: yy, x2: armLen - 10, y2: yy, stroke: col, 'stroke-width': 1.2 }, gx);
      }
      // Label outside tip
      const lx = cx + (armLen + 36) * Math.cos(r);
      const ly = cy + (armLen + 36) * Math.sin(r);
      el('text', {
        x: lx, y: ly - 2, fill: '#f1f5f9', 'font-size': 11, 'font-weight': 700,
        'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace',
      }, svg, `ε_${g.label} (${g.angleDeg}°)`);
      el('text', {
        x: lx, y: ly + 12, fill: col, 'font-size': 10.5,
        'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace',
      }, svg, `${fmt(g.measured, 0)} με`);
    });

    // Center hub
    el('circle', { cx, cy, r: 11, fill: '#334155', stroke: '#cbd5e1', 'stroke-width': 1.8 }, svg);
    el('text', { x: 200, y: 342, fill: '#94a3b8', 'font-size': 10.5, 'text-anchor': 'middle', 'font-family': 'ui-monospace, monospace' },
      svg, `Material: E=${res.input.E_GPa} GPa, ν=${res.input.nu}  |  G=${fmt(res.G_GPa, 1)} GPa`);
  }

  [rosEls.ea, rosEls.eb, rosEls.ec, rosEls.unit].forEach((n) => {
    n.addEventListener('input', updateRosette);
    n.addEventListener('change', updateRosette);
  });

  function loadRosettePreset(id) {
    const sc = S.VALIDATION_SCENARIOS.find((x) => x.id === id);
    if (!sc) return;
    rosEls.unit.value = 'ue';
    rosEls.ea.value = sc.inputs.ea;
    rosEls.eb.value = sc.inputs.eb;
    rosEls.ec.value = sc.inputs.ec;
    rosEls.E.value = sc.inputs.E_GPa;
    rosEls.nu.value = sc.inputs.nu;
    rosEls.mat.value = sc.inputs.E_GPa === 200 ? 'steel' : sc.inputs.E_GPa === 70 ? 'aluminum' : 'custom';
    setRosetteType(sc.inputs.rosetteType);
  }

  document.getElementById('load-rect-val').addEventListener('click', () => loadRosettePreset('rosette-rect'));
  document.getElementById('load-delta-val').addEventListener('click', () => loadRosettePreset('rosette-delta'));

  document.getElementById('send-to-stress').addEventListener('click', () => {
    const r = state.lastRosetteRes;
    if (!r) return;
    stressEls.unit.value = 'MPa';
    stressEls.sx.value = Number(r.stressMPa.sx.toFixed(3));
    stressEls.sy.value = Number(r.stressMPa.sy.toFixed(3));
    stressEls.txy.value = Number(r.stressMPa.txy.toFixed(3));
    const th = r.thetaP1 === null ? 0 : Number(r.thetaP1.toFixed(2));
    stressEls.theta.value = th;
    stressEls.thetaNum.value = th;
    updateStress();
    switchTab('stress');
  });

  /* ==================== TAB 3: AUTOMATED VALIDATION ==================== */
  function renderValidationSuite() {
    const container = document.getElementById('validation-container');
    container.innerHTML = '';
    let passed = 0;
    let totalChecks = 0;
    const TOL = 0.001;

    S.VALIDATION_SCENARIOS.forEach((sc) => {
      const card = document.createElement('div');
      card.className = 'val-card';

      let rows = [];
      let casePass = true;

      if (sc.type === 'stress') {
        const res = S.analyzeStress(sc.inputs.sx, sc.inputs.sy, sc.inputs.txy, sc.inputs.thetaDeg);
        const mapping = [
          ['σ_avg (MPa)', sc.expected.avg, res.avg],
          ['Radius R (MPa)', sc.expected.R, res.R],
          ['σ₁ (MPa)', sc.expected.s1, res.s1],
          ['σ₂ (MPa)', sc.expected.s2, res.s2],
          ['τ_max,in-plane (MPa)', sc.expected.tmaxInPlane, res.tmaxInPlane],
          ['θ_p1 (°)', sc.expected.thetaP1, res.thetaP1],
          ['σ_x′(θ) (MPa)', sc.expected.sxp, res.sxp],
          ['σ_y′(θ) (MPa)', sc.expected.syp, res.syp],
          ['τ_x′y′(θ) (MPa)', sc.expected.txpyp, res.txpyp],
        ];
        rows = mapping;
      } else {
        const res = S.analyzeRosette(sc.inputs.rosetteType, sc.inputs.ea, sc.inputs.eb, sc.inputs.ec, sc.inputs.E_GPa, sc.inputs.nu);
        rows = [
          ['ε_x (με)', sc.expected.ex, res.ex],
          ['ε_y (με)', sc.expected.ey, res.ey],
          ['γ_xy (με)', sc.expected.gxy, res.gxy],
          ['ε₁ (με)', sc.expected.e1, res.e1],
          ['ε₂ (με)', sc.expected.e2, res.e2],
          ['γ_max,in-plane (με)', sc.expected.gammaMaxInPlane, res.gammaMaxInPlane],
          ['θ_p1 (°)', sc.expected.thetaP1, res.thetaP1],
          ['σ₁ (MPa)', sc.expected.s1_MPa, res.stressMPa.s1],
          ['σ₂ (MPa)', sc.expected.s2_MPa, res.stressMPa.s2],
        ];
      }

      const rowHtml = rows.map(([name, exp, comp]) => {
        totalChecks++;
        const err = Math.abs(comp - exp);
        const ok = err <= TOL;
        if (ok) passed++; else casePass = false;
        return `<tr>
          <td>${name}</td>
          <td class="num">${exp.toFixed(4)}</td>
          <td class="num">${comp.toFixed(4)}</td>
          <td class="num">${err.toFixed(6)}</td>
          <td><span class="badge ${ok ? 'badge-pass' : 'badge-fail'}">${ok ? 'PASS' : 'FAIL'}</span></td>
        </tr>`;
      }).join('');

      const inputsText = sc.type === 'stress'
        ? `σ_x = ${sc.inputs.sx} MPa, σ_y = ${sc.inputs.sy} MPa, τ_xy = ${sc.inputs.txy} MPa, θ = ${sc.inputs.thetaDeg}°`
        : `${sc.inputs.rosetteType} | ε_a = ${sc.inputs.ea} με, ε_b = ${sc.inputs.eb} με, ε_c = ${sc.inputs.ec} με | E = ${sc.inputs.E_GPa} GPa, ν = ${sc.inputs.nu}`;

      card.innerHTML = `
        <div class="val-head">
          <h3>${sc.title}</h3>
          <div class="val-actions">
            <span class="badge ${casePass ? 'badge-pass' : 'badge-fail'}">${casePass ? 'ALL PASS' : 'CHECK'}</span>
            <button class="btn-secondary load-case-btn">Load into Analyzer →</button>
          </div>
        </div>
        <p class="val-desc">${sc.description}<br><strong>Inputs:</strong> <code>${inputsText}</code></p>
        <table class="val-table">
          <thead><tr><th>Quantity</th><th>Expected (Hand)</th><th>Computed (App)</th><th>|Error|</th><th>Status</th></tr></thead>
          <tbody>${rowHtml}</tbody>
        </table>
        <details class="step-details">
          <summary>View Independent Hand Calculation</summary>
          <pre class="mono-block">${sc.handDerivation.join('\n')}</pre>
        </details>
      `;

      card.querySelector('.load-case-btn').addEventListener('click', () => {
        if (sc.type === 'stress') {
          loadStressPreset(sc.id);
          switchTab('stress');
        } else {
          loadRosettePreset(sc.id);
          switchTab('rosette');
        }
      });

      container.appendChild(card);
    });

    const summary = document.getElementById('validation-summary');
    summary.textContent = `${passed} / ${totalChecks} Checks Passed`;
    summary.className = `badge ${passed === totalChecks ? 'badge-pass' : 'badge-fail'}`;
  }

  // Initialize application
  updateStress();
  updateRosette();
  renderValidationSuite();
})();
