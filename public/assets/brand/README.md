# Hermes logo assets

The approved master is the raven holding Hermes' caduceus at
[`docs/hermes-raven-ip-logo/hermes-raven-logo.svg`](../../../docs/hermes-raven-ip-logo/hermes-raven-logo.svg).

| Placement | Asset | Canvas |
| --- | --- | --- |
| App launcher, PWA install, Android icon and splash | [`hermes-raven-logo.svg`](./hermes-raven-logo.svg), [`../icon.png`](../icon.png), [`../icons/`](../icons/) | Warm cream `#F7F2EA` |
| Desktop and mobile navigation | [`hermes-raven-mark.svg`](./hermes-raven-mark.svg) | Transparent, narrow cream outline |
| Windows taskbar and window icon | [`hermes-raven-taskbar.ico`](./hermes-raven-taskbar.ico) | Transparent, stronger cream outline; 16, 24, 32, 48, 64, 128 and 256 px |
| Browser favicon | [`hermes-raven-taskbar.svg`](./hermes-raven-taskbar.svg) | Transparent |
| Large transparent raster use | [`hermes-raven-taskbar.png`](./hermes-raven-taskbar.png) | Transparent, 512 px |

The light outline makes the black raven visible on dark surfaces. The launcher
keeps its cream canvas so the same colors work in Android adaptive icons and
PWA install surfaces. The older `crow-*` assets in this directory are earlier
concepts and are not used by the app.

Regenerate the transparent SVG variants with
`python scripts/build-hermes-logo-variants.py`. Render the taskbar SVG to a
transparent 512 px PNG, then run
`python scripts/build-hermes-logo-variants.py --ico-from-png` to regenerate
the Windows icon.
