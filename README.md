<div align="center">

<!-- Animated Wave Header -->
<img width="100%" src="https://capsule-render.vercel.app/api?type=waving&color=0:275648,45:356e5d,100:5e9685&height=210&section=header&text=Synax%20Music&fontSize=56&fontColor=ffffff&fontAlignY=38&animation=fadeIn&desc=Porcelain%203D%20Droplet%20%E2%80%A2%20Synced%20Lyrics%20%E2%80%A2%20Powered%20by%20SynaxStudio&descAlignY=58&descSize=16" alt="Synax Music Header" />

<!-- Animated Typing SVG -->
<a href="https://github.com/synaxbotz">
  <img src="https://readme-typing-svg.demolab.com?font=Plus+Jakarta+Sans&weight=700&size=22&duration=3200&pause=900&color=356E5D&center=true&vCenter=true&width=640&lines=Real-Time+Synced+Lyrics+%26+320kbps+Audio+%F0%9F%8E%B5;Strict+Duration+%26+Version+Matching+Engine+%E2%9A%A1;Calm+Sage-Teal+Porcelain+3D+Droplet+UI+%F0%9F%92%A7;Built+with+%E2%9D%A4%EF%B8%8F+by+@synaxbotz+%E2%80%A2+SynaxStudio" alt="Typing SVG" />
</a>

<br />

<!-- Glossy Badges -->
<p align="center">
  <img src="https://img.shields.io/badge/Brand-SynaxStudio-275648?style=for-the-badge&logo=sparkles&logoColor=white" alt="SynaxStudio" />
  <img src="https://img.shields.io/badge/Creator-%40synaxbotz-356e5d?style=for-the-badge&logo=telegram&logoColor=white" alt="Creator @synaxbotz" />
  <img src="https://img.shields.io/badge/React-19-20232a?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-0f172a?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel Ready" />
</p>

<br />

<img src="https://user-images.githubusercontent.com/73097560/115834477-dbab4500-a447-11eb-908a-139a6edaec5c.gif" width="100%" alt="Animated divider" />

</div>

## ✨ Highlights

<table>
  <tr>
    <td width="50%">
      <h3>🎯 Zero-Mismatch Sync Engine</h3>
      <p>Shared strict matcher enforces exact <b>title similarity</b>, <b>version-tag parity</b> (never pairs Remix/Lofi/Acoustic/Kannada audio with original lyrics), <b>artist overlap</b>, and <b>≤ 12s duration locking</b>.</p>
    </td>
    <td width="50%">
      <h3>💧 Porcelain 3D Droplet UI</h3>
      <p>Clean muted <b>sage-teal &amp; pearl porcelain</b> theme with soft corner drop shadows on white glass cards, matching sage glow buttons, and silky 60fps ref-driven progress updates.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>🎵 Full 320kbps Proxy Audio</h3>
      <p>Same-origin <code>/api/audio</code> range-streaming proxy (<code>206 Partial Content</code>) powers live frequency visualization without CORS silence or lag.</p>
    </td>
    <td width="50%">
      <h3>🃏 Shareable Lyric Cards</h3>
      <p>Export crisp PNG lyric quote cards stamped with <b>@synaxbotz</b> in four curated themes: <i>Sage Glass</i>, <i>Pure Pearl</i>, <i>Eucalyptus</i>, and <i>Deep Pine</i>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>🌐 Multi-Script Typography</h3>
      <p>Automatic script detection and native typography for <b>Latin/Roman</b>, <b>Urdu Nastaliq (RTL)</b>, <b>Devanagari</b>, <b>Gurmukhi</b>, <b>Hangul</b>, and <b>CJK</b> lyrics.</p>
    </td>
    <td width="50%">
      <h3>👻 Hidden Chrome, Full Control</h3>
      <p>Swipeable hidden-thumb timeline scrubber and zero-scrollbar lyrics stage with smooth wheel, touch, click-to-seek, line looping, and offset tuning.</p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="https://user-images.githubusercontent.com/73097560/115834477-dbab4500-a447-11eb-908a-139a6edaec5c.gif" width="100%" alt="Animated divider" />
</div>

## ⌨️ Keyboard Shortcuts

| Key | Action |
| :---: | :--- |
| `Space` | Play / Pause track |
| `↑` / `↓` | Jump to previous / next lyric line |
| `←` / `→` | Seek backward / forward 5 seconds |
| `/` or `Ctrl+K` | Open instant song & lyrics search |

## 🏗️ Architecture

```text
Synax Music (SynaxStudio)
├── api/
│   ├── lyrics.ts          # Serverless lyrics endpoint (Synax → LRCLIB fallback)
│   ├── song.ts            # Serverless song search (title + artist + duration match)
│   └── audio.ts           # Allowlisted Range-forwarding audio stream proxy
├── server/
│   └── musicService.ts    # Shared matching, caching & normalization engine
├── src/
│   ├── components/        # TopBar, SyncedLyricsView, SearchOverlay, LyricCardModal...
│   ├── utils/
│   │   ├── trackMatcher.ts # Strict shared title / version / artist / duration matcher
│   │   ├── lyricsParser.ts # YAML & LRC parser + RTL / script detection
│   │   └── colorExtract.ts # Sage-teal porcelain palette tokens
│   ├── data/              # Instant boot featured tracks
│   ├── App.tsx            # Zero-lag ref-driven playback deck & lyrics stage
│   └── index.css          # Tailwind v4 + 3D droplet elevation styles
├── server.ts              # Local full-stack Express + Vite middleware server
└── vercel.json            # Production Vercel routing config
```

## 🚀 Local Setup & Vercel Deploy

### 1. Clone & Install
```bash
git clone https://github.com/synaxbotz/synax-music.git
cd synax-music
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your server-side API key (**never commit secrets or expose keys in client code**):

```env
SYNAX_API_KEY="YOUR_SYNAX_API_KEY"
SYNAX_API_BASE_URL="https://all-downloader-by.synaxbots.workers.dev/lyrics"
SYNAX_SONG_API_BASE_URL="https://all-downloader-by.synaxbots.workers.dev/song"
```

### 3. Run Locally
```bash
npm run dev
```

### 4. Deploy to Vercel
1. Push this repo to GitHub.
2. Import the project in **Vercel** (`vercel.json` is pre-configured).
3. Add `SYNAX_API_KEY` under **Project Settings → Environment Variables**.
4. Hit **Deploy**!

<div align="center">
  <img src="https://user-images.githubusercontent.com/73097560/115834477-dbab4500-a447-11eb-908a-139a6edaec5c.gif" width="100%" alt="Animated divider" />

### 👑 Credits

<a href="https://github.com/synaxbotz">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=700&size=18&duration=2600&pause=1000&color=275648&center=true&vCenter=true&width=520&lines=Designed+%26+Built+by+@synaxbotz;Powered+by+SynaxStudio+%E2%80%A2+Synax+Music" alt="Credits SVG" />
</a>

<br />

**Synax Music** • Crafted with passion by **`@synaxbotz`** (**SynaxStudio**)

<!-- Animated Wave Footer -->
<img width="100%" src="https://capsule-render.vercel.app/api?type=waving&color=0:5e9685,55:356e5d,100:275648&height=120&section=footer&animation=twinkling" alt="Footer Wave" />

</div>
