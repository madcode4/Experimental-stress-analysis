import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../solver.js');

const TOL = 1e-3;
let checks = 0;

function checkClose(label, actual, expected, tol = TOL) {
  checks++;
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `FAIL: ${label} — expected ${expected}, got ${actual} (diff=${Math.abs(actual - expected)})`
  );
}

for (const sc of S.VALIDATION_SCENARIOS) {
  if (sc.type === 'stress') {
    const r = S.analyzeStress(sc.inputs.sx, sc.inputs.sy, sc.inputs.txy, sc.inputs.thetaDeg);
    checkClose(`${sc.id}.avg`, r.avg, sc.expected.avg);
    checkClose(`${sc.id}.R`, r.R, sc.expected.R);
    checkClose(`${sc.id}.s1`, r.s1, sc.expected.s1);
    checkClose(`${sc.id}.s2`, r.s2, sc.expected.s2);
    checkClose(`${sc.id}.tmaxInPlane`, r.tmaxInPlane, sc.expected.tmaxInPlane);
    checkClose(`${sc.id}.thetaP1`, r.thetaP1, sc.expected.thetaP1);
    checkClose(`${sc.id}.sxp`, r.sxp, sc.expected.sxp);
    checkClose(`${sc.id}.syp`, r.syp, sc.expected.syp);
    checkClose(`${sc.id}.txpyp`, r.txpyp, sc.expected.txpyp);
    // Invariant checks
    checkClose(`${sc.id}.I1`, r.invariants.I1, r.invariants.I1_rot, 1e-9);
    checkClose(`${sc.id}.I2`, r.invariants.I2, r.invariants.I2_rot, 1e-6);
  } else {
    const r = S.analyzeRosette(sc.inputs.rosetteType, sc.inputs.ea, sc.inputs.eb, sc.inputs.ec, sc.inputs.E_GPa, sc.inputs.nu);
    checkClose(`${sc.id}.ex`, r.ex, sc.expected.ex);
    checkClose(`${sc.id}.ey`, r.ey, sc.expected.ey);
    checkClose(`${sc.id}.gxy`, r.gxy, sc.expected.gxy);
    checkClose(`${sc.id}.e1`, r.e1, sc.expected.e1);
    checkClose(`${sc.id}.e2`, r.e2, sc.expected.e2);
    checkClose(`${sc.id}.gammaMax`, r.gammaMaxInPlane, sc.expected.gammaMaxInPlane);
    checkClose(`${sc.id}.thetaP1`, r.thetaP1, sc.expected.thetaP1);
    checkClose(`${sc.id}.s1_MPa`, r.stressMPa.s1, sc.expected.s1_MPa);
    checkClose(`${sc.id}.s2_MPa`, r.stressMPa.s2, sc.expected.s2_MPa);
    // Forward strain reconstruction check
    for (const g of r.gauges) {
      checkClose(`${sc.id}.gauge_${g.label}`, g.recomputed, g.measured, 1e-9);
    }
  }
}

// Hydrostatic edge case check
const hydro = S.analyzeStress(50, 50, 0, 33);
assert.equal(hydro.isHydrostatic, true);
assert.equal(hydro.thetaP1, null);
checkClose('hydro.sxp', hydro.sxp, 50, 1e-9);

// Material validation bounds check
assert.throws(() => S.analyzeRosette('rectangular', 100, 100, 100, -10, 0.3));
assert.throws(() => S.analyzeRosette('rectangular', 100, 100, 100, 200, 0.5));
assert.throws(() => S.analyzeRosette('delta', 100, 100, 100, 200, -1.0));

console.log(`ALL ${checks} CHECKS + EDGE CASES PASSED.`);
