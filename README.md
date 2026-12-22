# 2D Stress & Strain Rosette Analyzer

An interactive, zero-dependency web application (HTML5, CSS3, vanilla JavaScript, SVG) for two-dimensional plane stress transformation, Mohr's circle visualization, and rectangular / delta strain rosette analysis under isotropic linear elasticity.

Runs directly in any modern browser with no build step required.

---

## Features

1. **Two-Dimensional Plane Stress Analysis**
   - Inputs: $\sigma_x$, $\sigma_y$, $\tau_{xy}$ (units: MPa, kPa, ksi, psi) and arbitrary plane angle $\theta$.
   - Outputs: $\sigma_{\text{avg}}$, circle radius $R$, principal stresses $\sigma_1, \sigma_2$ and angles $\theta_{p1}, \theta_{p2}$, maximum in-plane shear stress $\tau_{\max,\text{in-plane}}$ and planes $\theta_{s1}, \theta_{s2}$, absolute maximum shear stress $\tau_{\max,\text{abs}}$ ($\sigma_3 = 0$), von Mises equivalent stress $\sigma_v$, transformed stresses $(\sigma_{x'}, \sigma_{y'}, \tau_{x'y'})$, invariant checks ($I_1, I_2$), and live step-by-step equation substitution.
   - Interactive Mohr's circle with **drag-to-rotate** pointer control and hover tooltips.
   - Synchronized rotated stress element with color-coded tension/compression and equilibrium-consistent shear arrows.
   - Explicit hydrostatic stress ($R = 0$) handling and angle snap chips (`0°`, `θp1`, `θp2`, `θs1`, `θs2`).

2. **Strain Rosette Analysis**
   - Supports **Rectangular** ($0^\circ, 45^\circ, 90^\circ$) and **Delta / Equiangular** ($0^\circ, 60^\circ, 120^\circ$) rosettes.
   - Inputs: measured strains $\varepsilon_a, \varepsilon_b, \varepsilon_c$ ($\mu\varepsilon$ or $\text{m/m}$), Young's modulus $E$ (GPa), Poisson's ratio $\nu$ (plus common material presets).
   - Outputs: $\varepsilon_x, \varepsilon_y, \gamma_{xy}$ (engineering shear strain), $\varepsilon_{xy} = \gamma_{xy}/2$ (tensorial shear strain), principal strains $\varepsilon_1, \varepsilon_2$ and directions $\theta_{p1}, \theta_{p2}$, $\gamma_{\max,\text{in-plane}}$, out-of-plane strain $\varepsilon_z$, shear modulus $G$, Cartesian & principal plane stresses, and von Mises stress.
   - Visualizes both the physical rosette gauge geometry (color-coded for tension vs. compression) and the **Strain Mohr's circle** ($\varepsilon, \gamma/2$) with all three measured gauges inscribed on the circumference.
   - One-click **Send Stress State to 2D Stress Tab**.

3. **Built-In Live Validation Suite**
   - Runs 5 scenarios automatically in the browser (`3` 2D stress states + `1` rectangular rosette + `1` delta rosette), comparing independent hand calculations against `solver.js` outputs with absolute error and `PASS/FAIL` badges.
   - Includes CLI automated test suite (`node tests/verify.mjs`).

---

## Sign Conventions & Assumptions

- **Plane stress assumption:** $\sigma_z = \tau_{xz} = \tau_{yz} = 0$.
- **Material model:** Homogeneous, isotropic, linear elastic with $E > 0$ and $-1 < \nu < 0.5$.
- **Normal stress / strain:** Positive ($+$) denotes **tension / elongation**; negative ($-$) denotes **compression / contraction**.
- **Shear stress ($\tau_{xy}$):** Positive ($+$) acts in the $+y$ direction on the $+x$ face (and $+x$ direction on the $+y$ face).
- **Angle ($\theta$):** Measured **counterclockwise (CCW)** from the $+x$ axis to the outward normal $+x'$.
- **Mohr's circle axes:** Horizontal axis is $+\sigma$ (or $+\varepsilon$) right. Vertical axis defaults to $+\tau$ (or $+\gamma/2$) **downward**, plotting $X = (\sigma_x, +\tau_{xy})$ and $Y = (\sigma_y, -\tau_{xy})$ so a $+\theta$ CCW rotation on the physical element corresponds directly to a $+2\theta$ CCW rotation on Mohr's circle. A toggle allows plotting $+\tau$ upward if preferred.

---

## Governing Equations

### 1. 2D Plane Stress Transformation

$$\sigma_{\text{avg}} = \frac{\sigma_x + \sigma_y}{2}, \qquad \Delta = \frac{\sigma_x - \sigma_y}{2}, \qquad R = \sqrt{\Delta^2 + \tau_{xy}^2}$$

$$\sigma_1 = \sigma_{\text{avg}} + R, \qquad \sigma_2 = \sigma_{\text{avg}} - R, \qquad \tau_{\max,\text{in-plane}} = R$$

$$\tau_{\max,\text{abs}} = \frac{\max(\sigma_1, \sigma_2, 0) - \min(\sigma_1, \sigma_2, 0)}{2}, \qquad \sigma_v = \sqrt{\sigma_1^2 - \sigma_1\sigma_2 + \sigma_2^2}$$

$$\theta_{p1} = \frac{1}{2}\operatorname{atan2}(\tau_{xy}, \Delta), \qquad \theta_{p2} = \theta_{p1} + 90^\circ, \qquad \theta_{s1} = \theta_{p1} - 45^\circ, \qquad \theta_{s2} = \theta_{p1} + 45^\circ$$

$$\sigma_{x'} = \sigma_{\text{avg}} + \Delta\cos(2\theta) + \tau_{xy}\sin(2\theta)$$
$$\sigma_{y'} = \sigma_{\text{avg}} - \Delta\cos(2\theta) - \tau_{xy}\sin(2\theta)$$
$$\tau_{x'y'} = -\Delta\sin(2\theta) + \tau_{xy}\cos(2\theta)$$

*Note:* Using two-argument `atan2(τ_xy, Δ)` avoids division-by-zero when $\sigma_x = \sigma_y$ (pure shear) and unambiguously selects the direction of the **maximum** principal stress $\sigma_1$.

### 2. Strain Rosettes

General gauge equation at orientation $\theta_i$ (CCW from $+x$):

$$\varepsilon_i = \varepsilon_x\cos^2\theta_i + \varepsilon_y\sin^2\theta_i + \gamma_{xy}\sin\theta_i\cos\theta_i$$

* **Rectangular ($0^\circ, 45^\circ, 90^\circ$):**
  $$\varepsilon_x = \varepsilon_a, \qquad \varepsilon_y = \varepsilon_c, \qquad \gamma_{xy} = 2\varepsilon_b - (\varepsilon_a + \varepsilon_c)$$
* **Delta ($0^\circ, 60^\circ, 120^\circ$):**
  $$\varepsilon_x = \varepsilon_a, \qquad \varepsilon_y = \frac{2\varepsilon_b + 2\varepsilon_c - \varepsilon_a}{3}, \qquad \gamma_{xy} = \frac{2}{\sqrt{3}}(\varepsilon_b - \varepsilon_c)$$

Principal strains & out-of-plane strain ($\sigma_z = 0$):

$$\varepsilon_{\text{avg}} = \frac{\varepsilon_x + \varepsilon_y}{2}, \qquad R_\varepsilon = \sqrt{\left(\frac{\varepsilon_x - \varepsilon_y}{2}\right)^2 + \left(\frac{\gamma_{xy}}{2}\right)^2}$$
$$\varepsilon_{1,2} = \varepsilon_{\text{avg}} \pm R_\varepsilon, \qquad \gamma_{\max,\text{in-plane}} = 2R_\varepsilon, \qquad \theta_{p1} = \frac{1}{2}\operatorname{atan2}(\gamma_{xy}, \varepsilon_x - \varepsilon_y)$$
$$\varepsilon_z = -\frac{\nu}{1 - \nu}(\varepsilon_x + \varepsilon_y)$$

Isotropic plane-stress Hooke's law:

$$G = \frac{E}{2(1 + \nu)}, \qquad \sigma_1 = \frac{E}{1 - \nu^2}(\varepsilon_1 + \nu\varepsilon_2), \qquad \sigma_2 = \frac{E}{1 - \nu^2}(\varepsilon_2 + \nu\varepsilon_1)$$
$$\sigma_x = \frac{E}{1 - \nu^2}(\varepsilon_x + \nu\varepsilon_y), \qquad \sigma_y = \frac{E}{1 - \nu^2}(\varepsilon_y + \nu\varepsilon_x), \qquad \tau_{xy} = G\gamma_{xy}$$

Unit factor check: $1\text{ GPa} \times 1\ \mu\varepsilon = 10^9\text{ Pa} \times 10^{-6} = 10^3\text{ Pa} = 10^{-3}\text{ MPa}$.

---

## Validation Summary

All expected values were derived independently by hand and cross-checked against `solver.js` (pass tolerance: $10^{-3}$):

### Stress Case 1 — General Plane Stress (3-4-5 Circle)
- **Inputs:** $\sigma_x = 80\text{ MPa}$, $\sigma_y = 20\text{ MPa}$, $\tau_{xy} = +40\text{ MPa}$, $\theta = +30^\circ$
- **Results:** $\sigma_{\text{avg}} = 50.0000$, $R = 50.0000$, $\sigma_1 = 100.0000$, $\sigma_2 = 0.0000$, $\tau_{\max} = 50.0000\text{ MPa}$, $\theta_{p1} = +26.5651^\circ$, $\sigma_{x'} = 99.6410\text{ MPa}$, $\sigma_{y'} = 0.3590\text{ MPa}$, $\tau_{x'y'} = -5.9808\text{ MPa}$.

### Stress Case 2 — Mixed Tension-Compression & Negative Shear
- **Inputs:** $\sigma_x = -60\text{ MPa}$, $\sigma_y = 100\text{ MPa}$, $\tau_{xy} = -60\text{ MPa}$, $\theta = -25^\circ$
- **Results:** $\sigma_{\text{avg}} = 20.0000$, $R = 100.0000$, $\sigma_1 = 120.0000$, $\sigma_2 = -80.0000$, $\tau_{\max} = 100.0000\text{ MPa}$, $\theta_{p1} = -71.5651^\circ$, $\sigma_{x'} = 14.5397\text{ MPa}$, $\sigma_{y'} = 25.4603\text{ MPa}$, $\tau_{x'y'} = -99.8508\text{ MPa}$.

### Stress Case 3 — Pure Shear Edge Case
- **Inputs:** $\sigma_x = 0$, $\sigma_y = 0$, $\tau_{xy} = +50\text{ MPa}$, $\theta = +45^\circ$
- **Results:** $\sigma_1 = +50.0000$, $\sigma_2 = -50.0000\text{ MPa}$, $\theta_{p1} = +45.0000^\circ$, $\sigma_{x'} = +50.0000\text{ MPa}$, $\sigma_{y'} = -50.0000\text{ MPa}$, $\tau_{x'y'} = 0.0000\text{ MPa}$.

### Rosette Case 1 — Rectangular ($0^\circ, 45^\circ, 90^\circ$), Structural Steel
- **Inputs:** $\varepsilon_a = 400\ \mu\varepsilon$, $\varepsilon_b = 500\ \mu\varepsilon$, $\varepsilon_c = -200\ \mu\varepsilon$, $E = 200\text{ GPa}$, $\nu = 0.30$
- **Results:** $\varepsilon_x = 400.0000$, $\varepsilon_y = -200.0000$, $\gamma_{xy} = 800.0000\ \mu\varepsilon$, $\varepsilon_1 = 600.0000$, $\varepsilon_2 = -400.0000$, $\gamma_{\max} = 1000.0000\ \mu\varepsilon$, $\theta_{p1} = +26.5651^\circ$, $\sigma_1 = 105.4945\text{ MPa}$, $\sigma_2 = -48.3516\text{ MPa}$.

### Rosette Case 2 — Delta ($0^\circ, 60^\circ, 120^\circ$), Aluminum 6061-T6
- **Inputs:** $\varepsilon_a = 250\ \mu\varepsilon$, $\varepsilon_b = 450\ \mu\varepsilon$, $\varepsilon_c = -100\ \mu\varepsilon$, $E = 70\text{ GPa}$, $\nu = 0.33$
- **Results:** $\varepsilon_x = 250.0000$, $\varepsilon_y = 150.0000$, $\gamma_{xy} = 635.0853\ \mu\varepsilon$, $\varepsilon_1 = 521.4550$, $\varepsilon_2 = -121.4550$, $\gamma_{\max} = 642.9101\ \mu\varepsilon$, $\theta_{p1} = +40.5259^\circ$, $\sigma_1 = 37.8142\text{ MPa}$, $\sigma_2 = 3.9768\text{ MPa}$.

---

## Project Structure

```text
stress-strain-rosette-analyzer/
├── index.html          # Semantic HTML layout (4 modules)
├── styles.css          # Responsive dark engineering theme
├── solver.js           # Pure, dependency-free math & validation engine
├── app.js              # Interactive SVG charts, drag-to-rotate, UI bindings
├── tests/
│   └── verify.mjs      # Automated Node.js unit & invariant test script
├── .github/
│   └── workflows/
│       └── pages.yml   # Optional GitHub Pages auto-deploy workflow
├── .gitignore
└── README.md
```

---

## Running Locally & Verification

Open `index.html` directly in any modern browser, or run a local server:

```bash
python3 -m http.server 8000
```

Run the automated CLI verification tests (requires Node.js 18+):

```bash
node tests/verify.mjs
```

---

## Privacy Notice

This repository contains no personal data, API keys, credentials, or external tracking scripts.
