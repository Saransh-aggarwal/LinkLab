# LinkLab

**Many links. One simple gesture.**

LinkLab is a lightweight, zero-dependency Manifest V3 browser extension for Chromium browsers (Chrome, Edge, Brave). Designed for trackpad and keyboard-only use: hold a customizable shortcut and glide the cursor across any links to draw a selection box and open them in background tabs with an optional stagger delay.

## Features

- **Keyboard-Only Area Selection**: Hold `Shift + Z` (customizable) to switch the cursor into a crisp circle, then glide over any links to draw a rounded selection box—no click-and-drag required.
- **Staggered Tab Opening**: Configure a delay between opening tabs (`1.5s` default, presets `0s`, `1s`, `1.5s`, `2s`, or custom seconds) so target sites do not rate-limit requests.
- **Customizable Shortcut**: Rebind the activation key and modifiers directly from the popup.
- **Per-Site & Global Toggles**: Pause LinkLab globally or disable it on specific hostnames with one click.
- **Lightweight & Memory-Efficient**: Idle-zero content script with no DOM injection until selection starts, Shadow DOM isolation, `requestAnimationFrame` throttling, and full teardown on release or `Esc`.

## Installation (Load Unpacked)

1. Clone or download this repository.
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `LinkLab` folder.

## Usage

1. Press `Shift + Z` (or your configured shortcut) — your cursor turns into a circle.
2. Move across links on your touchpad (no button holding required) to draw the selection box.
3. Click (or press `Enter` / `Shift + Z` again) to open all highlighted links in background tabs. You can also hold `Shift + Z`, move, and release.
4. Press `Esc` or right-click to cancel without opening tabs.
5. Click the **LinkLab** toolbar icon to toggle global/site status, change the delay, or record a new shortcut.

## Project Structure

```text
LinkLab/
├── manifest.json                  # Manifest V3 configuration
├── assets/
│   ├── icon.svg                   # Source vector logo
│   └── icons/                     # 16, 32, 48, 128px PNG icons
└── src/
    ├── shared/defaults.js         # Default settings & chrome.storage helpers
    ├── background/service-worker.js # Sequential delayed background tab opener
    ├── content/content.js         # Lazy Shadow DOM area selector
    └── popup/
        ├── popup.html             # Extension popup card
        ├── popup.css              # Light card styling
        └── popup.js               # Settings, shortcut recorder & site toggle
```

## License

[MIT](LICENSE)
# LinkLab
