/**
 * 2D Plane Stress & Strain Rosette Analytical Solver
 * Sign Conventions:
 *   - Normal stress (sigma): Positive (+) in tension, negative (-) in compression.
 *   - Shear stress (tau_xy): Positive (+) acting in the +y direction on the +x face
 *     (and +x direction on the +y face).
 *   - Rotation angle (theta): Angle from +x to outward normal +x', positive CCW.
 *   - Engineering shear strain (gamma_xy): gamma_xy = 2 * epsilon_xy (tensorial shear strain).
 *   - Mohr's Circle default plot: +sigma (right), +tau (downward), so +theta CCW on element
 *     corresponds directly to +2*theta CCW on Mohr's Circle.
 */

(function (globalScope) {
  'use strict';

  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;
  const EPS = 1e-12;

  const STRESS_TO_MPA = {
    MPa: 1,
    kPa: 1e-3,
    Pa: 1e-6,
    GPa: 1e3,
    ksi: 6.894757293168361,
    psi: 6.894757293168361e-3,
  };

  const STRAIN_TO_MICRO = {
    ue: 1,
    strain: 1e6,
    percent: 1e4,
  };

  const MATERIALS = {
    steel: { name: 'Structural Steel (A36)', E_GPa: 200, nu: 0.30 },
    aluminum: { name: 'Aluminum 6061-T6', E_GPa: 70, nu: 0.33 },
    titanium: { name: 'Titanium Ti-6Al-4V', E_GPa: 113.8, nu: 0.34 },
    brass: { name: 'Cartridge Brass', E_GPa: 110, nu: 0.34 },
    stainless: { name: 'Stainless Steel 304', E_GPa: 193, nu: 0.29 },
  };

  /**
   * Normalize angle in degrees into (-90, 90].
   */
  function normalizePrincipalAngle(deg) {
    let a = deg;
    while (a <= -90) a += 180;
    while (a > 90) a -= 180;
    if (Math.abs(a) < 1e-10) a = 0;
    return a;
  }

  /**
   * Normalize angle in degrees into [-180, 180].
   */
  function normalizeAngle180(deg) {
    let a = deg;
    while (a <= -180) a += 360;
    while (a > 180) a -= 360;
    if (Math.abs(a) < 1e-10) a = 0;
    return a;
  }

  /**
   * Transform a 2D stress state (sx, sy, txy) to a plane rotated CCW by thetaDeg.
   */
  function transformStress(sx, sy, txy, thetaDeg) {
    const avg = 0.5 * (sx + sy);
    const diff = 0.5 * (sx - sy);
    const twoTheta = 2 * thetaDeg * DEG2RAD;
    const c = Math.cos(twoTheta);
    const s = Math.sin(twoTheta);
    return {
      sxp: avg + diff * c + txy * s,
      syp: avg - diff * c - txy * s,
      txpyp: -diff * s + txy * c,
    };
  }

  /**
   * Complete 2D Plane Stress Analysis.
   * Inputs may be in any consistent stress unit (MPa, kPa, ksi, psi).
   */
  function analyzeStress(sx, sy, txy, thetaDeg) {
    if (![sx, sy, txy, thetaDeg].every(Number.isFinite)) {
      throw new Error('All stress inputs and plane angle must be finite real numbers.');
    }

    const avg = 0.5 * (sx + sy);
    const diff = 0.5 * (sx - sy);
    const R = Math.hypot(diff, txy);

    const s1 = avg + R;
    const s2 = avg - R;
    const tmaxInPlane = R;

    // Absolute maximum shear stress under plane stress (sigma_3 = 0)
    const sorted3D = [s1, s2, 0].sort((a, b) => b - a);
    const tmaxAbs = 0.5 * (sorted3D[0] - sorted3D[2]);

    // Hydrostatic / isotropic state check (R == 0)
    const isHydrostatic = R <= EPS * Math.max(1, Math.abs(sx), Math.abs(sy));

    let thetaP1 = null;
    let thetaP2 = null;
    let thetaS1 = null;
    let thetaS2 = null;

    if (!isHydrostatic) {
      thetaP1 = normalizePrincipalAngle(0.5 * Math.atan2(txy, diff) * RAD2DEG);
      thetaP2 = normalizePrincipalAngle(thetaP1 + 90);
      thetaS1 = normalizePrincipalAngle(thetaP1 - 45); // plane with tau = +R
      thetaS2 = normalizePrincipalAngle(thetaP1 + 45); // plane with tau = -R
    }

    const transformed = transformStress(sx, sy, txy, thetaDeg);

    // Stress invariants check
    const I1 = sx + sy;
    const I1_rot = transformed.sxp + transformed.syp;
    const I2 = sx * sy - txy * txy;
    const I2_rot = transformed.sxp * transformed.syp - transformed.txpyp * transformed.txpyp;

    // von Mises equivalent stress for plane stress (sigma_3 = 0)
    const vonMises = Math.sqrt(Math.max(0, s1 * s1 - s1 * s2 + s2 * s2));

    return {
      input: { sx, sy, txy, thetaDeg },
      avg,
      diff,
      R,
      s1,
      s2,
      s3: 0,
      tmaxInPlane,
      tmaxAbs,
      isHydrostatic,
      thetaP1,
      thetaP2,
      thetaS1,
      thetaS2,
      sxp: transformed.sxp,
      syp: transformed.syp,
      txpyp: transformed.txpyp,
      invariants: { I1, I1_rot, I2, I2_rot },
      vonMises,
      circlePoints: {
        C: { s: avg, t: 0 },
        X: { s: sx, t: txy },
        Y: { s: sy, t: -txy },
        Xp: { s: transformed.sxp, t: transformed.txpyp },
        Yp: { s: transformed.syp, t: -transformed.txpyp },
        P1: { s: s1, t: 0 },
        P2: { s: s2, t: 0 },
        S1: { s: avg, t: R },
        S2: { s: avg, t: -R },
      },
    };
  }

  /**
   * Forward strain transformation at angle thetaDeg CCW from +x.
   */
  function transformStrain(ex, ey, gxy, thetaDeg) {
    const r = thetaDeg * DEG2RAD;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const twoR = 2 * thetaDeg * DEG2RAD;
    return {
      normal: ex * c * c + ey * s * s + gxy * s * c,
      halfShear: -0.5 * (ex - ey) * Math.sin(twoR) + 0.5 * gxy * Math.cos(twoR),
    };
  }

  /**
   * Complete Strain Rosette Analysis (Isotropic Linear Elasticity, Plane Stress).
   * @param {'rectangular'|'delta'} rosetteType
   * @param {number} ea - Gauge A strain in microstrain (ue) at 0 deg
   * @param {number} eb - Gauge B strain in microstrain (ue) at 45 deg (rect) or 60 deg (delta)
   * @param {number} ec - Gauge C strain in microstrain (ue) at 90 deg (rect) or 120 deg (delta)
   * @param {number} E_GPa - Young's modulus in GPa (> 0)
   * @param {number} nu - Poisson's ratio (-1 < nu < 0.5)
   */
  function analyzeRosette(rosetteType, ea, eb, ec, E_GPa, nu) {
    if (![ea, eb, ec, E_GPa, nu].every(Number.isFinite)) {
      throw new Error('All rosette strains, Young\'s modulus, and Poisson\'s ratio must be finite numbers.');
    }
    if (E_GPa <= 0) {
      throw new Error('Young\'s modulus E must be strictly positive (E > 0).');
    }
    if (nu <= -1 || nu >= 0.5) {
      throw new Error('Poisson\'s ratio nu must satisfy -1 < nu < 0.5 for stable isotropic elasticity.');
    }

    let ex, ey, gxy, angles;
    if (rosetteType === 'rectangular') {
      angles = [0, 45, 90];
      ex = ea;
      ey = ec;
      gxy = 2 * eb - (ea + ec);
    } else if (rosetteType === 'delta') {
      angles = [0, 60, 120];
      ex = ea;
      ey = (2 * eb + 2 * ec - ea) / 3;
      gxy = (2 / Math.sqrt(3)) * (eb - ec);
    } else {
      throw new Error('Unsupported rosette type. Choose "rectangular" or "delta".');
    }

    const exy = 0.5 * gxy; // tensorial shear strain
    const avgE = 0.5 * (ex + ey);
    const diffE = 0.5 * (ex - ey);
    const Re = Math.hypot(diffE, exy);

    const e1 = avgE + Re;
    const e2 = avgE - Re;
    const gammaMaxInPlane = 2 * Re;

    // Out-of-plane normal strain under plane stress (sigma_z = 0)
    const ez = -(nu / (1 - nu)) * (ex + ey);

    const isIsotropicStrain = Re <= EPS * Math.max(1, Math.abs(ea), Math.abs(eb), Math.abs(ec));
    const thetaP1 = isIsotropicStrain ? null : normalizePrincipalAngle(0.5 * Math.atan2(gxy, ex - ey) * RAD2DEG);
    const thetaP2 = thetaP1 === null ? null : normalizePrincipalAngle(thetaP1 + 90);

    // Hooke's Law for Plane Stress:
    // E [GPa] * strain [ue = 1e-6] = 1e9 Pa * 1e-6 = 1e3 Pa = 1e-3 MPa
    const G_GPa = E_GPa / (2 * (1 + nu));
    const factor = (E_GPa * 1e-3) / (1 - nu * nu);

    const sx_MPa = factor * (ex + nu * ey);
    const sy_MPa = factor * (ey + nu * ex);
    const txy_MPa = G_GPa * 1e-3 * gxy;

    const s1_MPa = factor * (e1 + nu * e2);
    const s2_MPa = factor * (e2 + nu * e1);
    const tmaxInPlane_MPa = 0.5 * (s1_MPa - s2_MPa);
    const vonMises_MPa = Math.sqrt(Math.max(0, s1_MPa * s1_MPa - s1_MPa * s2_MPa + s2_MPa * s2_MPa));

    const sorted3D = [s1_MPa, s2_MPa, 0].sort((a, b) => b - a);
    const tmaxAbs_MPa = 0.5 * (sorted3D[0] - sorted3D[2]);

    // Forward check on gauges (for Mohr's circle plotting & self-consistency)
    const gauges = [ea, eb, ec].map((val, i) => {
      const t = transformStrain(ex, ey, gxy, angles[i]);
      return {
        label: ['a', 'b', 'c'][i],
        angleDeg: angles[i],
        measured: val,
        recomputed: t.normal,
        halfShear: t.halfShear,
        residual: Math.abs(t.normal - val),
      };
    });

    return {
      input: { rosetteType, ea, eb, ec, E_GPa, nu },
      angles,
      ex,
      ey,
      gxy,
      exy,
      avgE,
      diffE,
      Re,
      e1,
      e2,
      ez,
      gammaMaxInPlane,
      isIsotropicStrain,
      thetaP1,
      thetaP2,
      G_GPa,
      stressMPa: {
        sx: sx_MPa,
        sy: sy_MPa,
        txy: txy_MPa,
        s1: s1_MPa,
        s2: s2_MPa,
        tmaxInPlane: tmaxInPlane_MPa,
        tmaxAbs: tmaxAbs_MPa,
        vonMises: vonMises_MPa,
      },
      gauges,
    };
  }

  /**
   * Validation Scenarios: 3 Plane Stress cases + 1 Rectangular + 1 Delta Rosette
   * Expected values verified independently by closed-form hand calculations.
   */
  const VALIDATION_SCENARIOS = [
    {
      id: 'stress-1',
      type: 'stress',
      title: 'Stress Case 1: General Plane Stress (3-4-5 Circle)',
      description: 'Tension-dominant biaxial state with positive shear and oblique plane (+30° CCW).',
      unit: 'MPa',
      inputs: { sx: 80, sy: 20, txy: 40, thetaDeg: 30 },
      expected: {
        avg: 50.0,
        R: 50.0,
        s1: 100.0,
        s2: 0.0,
        tmaxInPlane: 50.0,
        thetaP1: 26.5651,
        sxp: 99.6410,
        syp: 0.3590,
        txpyp: -5.9808,
      },
      handDerivation: [
        'σ_avg = (80 + 20) / 2 = 50 MPa; Δ = (80 − 20) / 2 = 30 MPa',
        'R = √(30² + 40²) = √(900 + 1600) = √2500 = 50 MPa (exact 3-4-5 triangle)',
        'σ₁ = 50 + 50 = 100 MPa; σ₂ = 50 − 50 = 0 MPa; τ_max,in-plane = R = 50 MPa',
        'θ_p1 = ½·atan2(40, 30) = ½·(53.1301°) = +26.5651° CCW',
        'At θ = 30° (2θ = 60°): cos 60° = 0.5, sin 60° = √3/2 ≈ 0.866025',
        'σ_x′ = 50 + 30(0.5) + 40(√3/2) = 65 + 20√3 = 99.6410 MPa',
        'σ_y′ = 50 − 30(0.5) − 40(√3/2) = 35 − 20√3 = 0.3590 MPa',
        'τ_x′y′ = −30(√3/2) + 40(0.5) = 20 − 15√3 = −5.9808 MPa',
      ],
    },
    {
      id: 'stress-2',
      type: 'stress',
      title: 'Stress Case 2: Mixed Compression-Tension & Negative Shear',
      description: 'Tests negative σ_x, negative τ_xy, and clockwise plane angle (−25°).',
      unit: 'MPa',
      inputs: { sx: -60, sy: 100, txy: -60, thetaDeg: -25 },
      expected: {
        avg: 20.0,
        R: 100.0,
        s1: 120.0,
        s2: -80.0,
        tmaxInPlane: 100.0,
        thetaP1: -71.5651,
        sxp: 14.5397,
        syp: 25.4603,
        txpyp: -99.8508,
      },
      handDerivation: [
        'σ_avg = (−60 + 100) / 2 = 20 MPa; Δ = (−60 − 100) / 2 = −80 MPa',
        'R = √((−80)² + (−60)²) = √10000 = 100 MPa',
        'σ₁ = 20 + 100 = 120 MPa; σ₂ = 20 − 100 = −80 MPa; τ_max,in-plane = 100 MPa',
        '2θ_p1 = atan2(−60, −80) = −143.1301° ⇒ θ_p1 = −71.5651° (equiv. +18.4349° for σ₂)',
        'At θ = −25° (2θ = −50°): cos(−50°) ≈ 0.642788, sin(−50°) ≈ −0.766044',
        'σ_x′ = 20 − 80(0.642788) − 60(−0.766044) = 14.5397 MPa',
        'σ_y′ = 20 + 80(0.642788) + 60(−0.766044) = 25.4603 MPa',
        'τ_x′y′ = +80(−0.766044) − 60(0.642788) = −99.8508 MPa',
      ],
    },
    {
      id: 'stress-3',
      type: 'stress',
      title: 'Stress Case 3: Pure Shear State',
      description: 'Boundary check: σ_x = σ_y = 0, τ_xy = 50 MPa, transformed to +45° principal plane.',
      unit: 'MPa',
      inputs: { sx: 0, sy: 0, txy: 50, thetaDeg: 45 },
      expected: {
        avg: 0.0,
        R: 50.0,
        s1: 50.0,
        s2: -50.0,
        tmaxInPlane: 50.0,
        thetaP1: 45.0,
        sxp: 50.0,
        syp: -50.0,
        txpyp: 0.0,
      },
      handDerivation: [
        'σ_avg = 0 MPa; Δ = 0 MPa; R = √(0² + 50²) = 50 MPa',
        'σ₁ = +50 MPa, σ₂ = −50 MPa, θ_p1 = ½·atan2(50, 0) = +45°',
        'At θ = 45° (2θ = 90°): σ_x′ = 50·sin 90° = +50 MPa, σ_y′ = −50 MPa, τ_x′y′ = 0',
      ],
    },
    {
      id: 'rosette-rect',
      type: 'rosette',
      title: 'Rosette Case 1: Rectangular (0°, 45°, 90°) — Steel',
      description: 'Structural steel plate (E = 200 GPa, ν = 0.30) with exact 3-4-5 strain circle.',
      inputs: { rosetteType: 'rectangular', ea: 400, eb: 500, ec: -200, E_GPa: 200, nu: 0.30 },
      expected: {
        ex: 400.0,
        ey: -200.0,
        gxy: 800.0,
        e1: 600.0,
        e2: -400.0,
        gammaMaxInPlane: 1000.0,
        thetaP1: 26.5651,
        s1_MPa: 105.4945,
        s2_MPa: -48.3516,
      },
      handDerivation: [
        'ε_x = ε_a = 400 με; ε_y = ε_c = −200 με',
        'γ_xy = 2ε_b − (ε_a + ε_c) = 2(500) − (400 − 200) = 800 με (γ_xy/2 = 400 με)',
        'ε_avg = (400 − 200)/2 = 100 με; Δ_ε = (400 + 200)/2 = 300 με',
        'R_ε = √(300² + 400²) = 500 με ⇒ ε₁ = 600 με, ε₂ = −400 με, γ_max = 1000 με',
        'θ_p1 = ½·atan2(800, 600) = +26.5651° CCW',
        'Factor = E/(1 − ν²) = (200×10⁻³)/(1 − 0.09) = 0.2197802 MPa/με',
        'σ₁ = 0.2197802 × [600 + 0.30(−400)] = 0.2197802 × 480 = 105.4945 MPa',
        'σ₂ = 0.2197802 × [−400 + 0.30(600)] = 0.2197802 × (−220) = −48.3516 MPa',
      ],
    },
    {
      id: 'rosette-delta',
      type: 'rosette',
      title: 'Rosette Case 2: Delta (0°, 60°, 120°) — Aluminum 6061-T6',
      description: 'Aluminum alloy skin (E = 70 GPa, ν = 0.33) under equiangular rosette measurement.',
      inputs: { rosetteType: 'delta', ea: 250, eb: 450, ec: -100, E_GPa: 70, nu: 0.33 },
      expected: {
        ex: 250.0,
        ey: 150.0,
        gxy: 635.0853,
        e1: 521.4550,
        e2: -121.4550,
        gammaMaxInPlane: 642.9101,
        thetaP1: 40.5259,
        s1_MPa: 37.8142,
        s2_MPa: 3.9768,
      },
      handDerivation: [
        'ε_x = ε_a = 250 με',
        'ε_y = (2ε_b + 2ε_c − ε_a)/3 = (900 − 200 − 250)/3 = 450/3 = 150 με',
        'γ_xy = (2/√3)(ε_b − ε_c) = (2/√3)(450 − (−100)) = 1100/√3 = 635.0853 με',
        'ε_avg = (250 + 150)/2 = 200 με; R_ε = √(50² + (550/√3)²) = 321.4550 με',
        'ε₁ = 521.4550 με; ε₂ = −121.4550 με; γ_max = 642.9101 με',
        'θ_p1 = ½·atan2(635.0853, 100) = +40.5259° CCW',
        'Factor = (70×10⁻³)/(1 − 0.33²) = 0.07/0.8911 = 0.0785546 MPa/με',
        'σ₁ = 0.0785546 × [521.4550 + 0.33(−121.4550)] = 37.8142 MPa',
        'σ₂ = 0.0785546 × [−121.4550 + 0.33(521.4550)] = 3.9768 MPa',
      ],
    },
  ];

  const API = {
    STRESS_TO_MPA,
    STRAIN_TO_MICRO,
    MATERIALS,
    VALIDATION_SCENARIOS,
    normalizePrincipalAngle,
    normalizeAngle180,
    transformStress,
    analyzeStress,
    transformStrain,
    analyzeRosette,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  } else {
    globalScope.MechanicsSolver = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
