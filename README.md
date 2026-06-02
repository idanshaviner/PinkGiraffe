# 🦒 PinkGiraffe

Detects unknown / third-party data traffic on webpages, then uses a local AI
model to flag possible data leaks and harmful destinations.

## Structure

| Folder       | What it is                                                        |
| ------------ | ----------------------------------------------------------------- |
| `extension/` | Chrome extension (Manifest V3, plain JS) that watches page traffic |
| `app/`       | Local app on `127.0.0.1` that analyzes traffic with an SLM/LLM     |

## Roadmap

- [x] **Phase 1** — Hello-world extension (button changes page background)
- [ ] **Phase 2** — Detect & report first- vs third-party network traffic
- [ ] **Phase 3** — Local AI app that classifies leaks / harmful destinations
- [ ] **Phase 4** — Connect extension ↔ app for live verdicts

## Loading the extension (Phase 1)

1. Open Chrome → `chrome://extensions`
2. Toggle **Developer mode** (top-right) ON
3. Click **Load unpacked** → select the `extension/` folder
4. Pin the 🦒 icon, open a normal webpage, click the icon, hit **Change background**
5. After editing any file, return to `chrome://extensions` and click the ↻ reload icon on the PinkGiraffe card
