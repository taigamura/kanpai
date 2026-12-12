# Instagram seamless carousel (pm item kanpai-1212-2)

Replaces the old beer-art carousel with the 1.0.5 dice style (no drinking imagery or wording, no em dashes).
Post `Instagram_1of3.png` → `2of3` → `3of3` as one carousel (4:5, 1080×1350); swiping stitches them
into one scene (`Instagram_master.png`, 3240×1350). Dice tiles straddle both seams.

| Slide | Headline | Sub | Phones |
|---|---|---|---|
| 1 | スマホ1台で、**8つ**のゲーム。 + ワイワイ！ dice logo | みんなで回して遊ぶパーティーゲーム集 | home |
| 2 | 負けたら、**罰ゲーム**！ | 負けた回数も自動で記録 | ハイ&ロー, 匿名アンケート |
| 3 | 準備ゼロで、**すぐ**遊べる。 | 通信もログインも不要 · pill: App Storeで配信中 | 英語禁止, 意思疎通 |

How made: the raw captures are gone, so `carousel.py` lifts each phone (frame + yellow shadow) from the
shipped `appstore_6.9` panels with a flood-fill mask and composes it on the same paper + dot canvas,
using the app fonts (Dela Gothic One / RocknRoll One from node_modules).
Re-render from the repo root: `python store-assets/instagram/carousel.py` (needs numpy + pillow).
`contact-sheet.png` = the three slides side by side.
