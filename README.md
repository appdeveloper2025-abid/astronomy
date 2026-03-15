# 🌌 Astronomy with ABID

**Interactive 3D Universe Explorer** — Solar System, Galaxies, Astro Player & More.
Created by **ABID**.

---

## 🚀 Features

| Mode | Description |
|---|---|
| ☀️ Solar System | All 8 planets with moons, orbit rings, real tilt & speed |
| 🌌 Milky Way | 150,000+ stars, spiral arms |
| 🔭 Other Galaxies | Andromeda, Triangulum & more |
| 🌕 Moons | Luna, Titan, Europa & more |
| ⭐ Notable Stars | Giants, Dwarfs, Supernovae |
| 🛸 Alien Ships | Sci-Fi fleet in deep space |
| 🌍 Earth 3D | Surface, mantle, core & oceans |
| 🚀 Astro Player | Fly, land & explore all 8 planets |

---

## 📁 File Structure

```
Solar System 3D/
├── index.html          ← Main app (PWA entry point)
├── astroplayer.html    ← Standalone Astro Player (self-contained)
├── main.js             ← Three.js engine + all scene modes
├── astroplayer.js      ← Astro Player logic (used by index.html)
├── style.css           ← All styles (main app + AP HUD)
├── manifest.json       ← PWA manifest (icons, shortcuts, theme)
├── sw.js               ← Service Worker (offline cache)
├── favicon.svg         ← Browser tab icon
├── icon-192.svg        ← PWA icon (192×192)
└── icon-512.svg        ← PWA icon (512×512)
```

---

## 🔗 How Everything Links Together

```
index.html
  ├── loads style.css
  ├── loads Three.js r128 (CDN)
  ├── loads main.js  (deferred after Three.js)
  ├── loads astroplayer.js  (deferred after main.js)
  ├── registers sw.js  (Service Worker — offline support)
  └── mission button [ASTRO PLAYER] → opens astroplayer.html

astroplayer.html  (fully standalone — no external JS files)
  ├── loads Three.js r128 (CDN, inline loader)
  ├── all CSS embedded in <style>
  ├── all JS in <script> blocks (Parts 1–8)
  └── EXIT button → redirects back to index.html

sw.js  (caches all local files for offline use)
  ├── index.html
  ├── astroplayer.html
  ├── style.css
  ├── main.js
  ├── astroplayer.js
  ├── manifest.json
  └── all SVG icons

manifest.json  (PWA shortcuts)
  ├── shortcut: Solar System → /?mode=solar
  └── shortcut: Astro Player → /astroplayer.html
```

---

## 🎮 Controls

### Main App (index.html)
| Input | Action |
|---|---|
| Drag | Orbit camera |
| Scroll / Pinch | Zoom in/out |
| Click planet | Open info dialog |
| `SPACE` | Pause/resume orbits |
| `R` | Reset camera |
| `L` | Toggle labels |
| `ESC` | Return to menu |

### Astro Player (astroplayer.html)
| Input | Action |
|---|---|
| Click planet button | Fly to planet |
| `Arrow Keys` | Move spacecraft / walk on surface |
| `Shift` | Toggle Walk / Fly mode |
| `W / S` | Rise / Descend (fly mode) |
| Drag / Pinch | Orbit camera (orbital view) |
| On-screen D-pad | Mobile flight controls |
| `EXIT` button | Return to main menu |

---

## 🌐 Running the App

> **Requires a local web server** — browsers block ES modules and service workers on `file://`.

### Option 1 — VS Code Live Server
1. Install the **Live Server** extension
2. Right-click `index.html` → **Open with Live Server**

### Option 2 — Python
```bash
cd "Solar System 3D"
python -m http.server 8080
```
Then open `http://localhost:8080`

### Option 3 — Node.js
```bash
npx serve "Solar System 3D"
```

---

## 📱 PWA — Install as App

- **Android / Chrome**: tap the browser menu → **Add to Home Screen**
- **iOS Safari**: tap **Share** → **Add to Home Screen**
- **Desktop Chrome/Edge**: click the install icon in the address bar

Once installed, the app works **fully offline** thanks to the service worker.

---

## 🛠 Tech Stack

- **Three.js r128** — 3D rendering (loaded via CDN)
- **Vanilla JS** — no build tools, no frameworks
- **Canvas API** — visor overlay, radar, speed gauge, warp tunnel, minimap
- **Web Audio API** — button sounds, warp drive tones
- **Service Worker** — offline caching (cache-first for local, network-first for CDN)
- **PWA Manifest** — installable app with shortcuts

---

## ✦ Credits

Built with ❤️ by **ABID**
