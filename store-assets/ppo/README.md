# PPO first-panel variants (pm item kanpai-1212-1)

Two alternative first panels for an App Store Product Page Optimization test (JA only).
Control = the live set (`../appstore_6.*/AppStore_01_home.png`, 1.0.5, 2026-12-05).

| Variant | Angle | Headline | Sub | Phone screen |
|---|---|---|---|---|
| A `PPO_A_moment_01` | the game moment | 負けたのは、**だれだ**？ | スマホを回して遊ぶ8つのパーティーゲーム | ハイ&ロー loss + 罰ゲーム reveal (from panel 02) |
| B `PPO_B_nosetup_01` | zero setup | 準備ゼロで、**すぐ**遊べる。 | アカウント不要・オフラインでもOK | home (same as control) |

Sizes: `appstore_6.9/` 1320×2868 (APP_IPHONE_67), `appstore_6.7/` 1284×2778 (APP_IPHONE_65).
`contact-sheet.png`: control, A 6.7, B 6.7, A 6.9, B 6.9.

Suggested treatment orders (slot 1 decides the search card):
- A: A, 01_home, 03_anketo, 04_eigokinshi, 05_ishisotsu, 06_turns (penalty screen moves to slot 1, so 02 drops out to avoid showing it twice).
- B: B, 02_penalty, 03..06 (only the caption differs from control: a clean copy test).

How made: the raw dev-web captures behind the 1.0.5 panels are not on disk, so `recaption.py`
keeps each shipped panel's phone/dice/canvas, repaints the caption zone (paper + dot grid fitted
to the original), and draws the new caption in Dela Gothic One / RocknRoll One at the measured
positions. Calibrated by re-drawing the control caption: widths match to the pixel.
Re-render: `python recaption.py variants.json <repo-root>` (needs numpy + pillow).

No drinking imagery or wording; no em dashes.
