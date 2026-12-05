# Art assets

## Ninja Adventure – Asset Pack (used by the default pixel-art renderer, `/` and `/art.html`)

- Authors: Pixel-boy and AAA
- Source: https://pixel-boy.itch.io/ninja-adventure-asset-pack (downloaded 2026-12-05, "Ninja Adventure - Asset Pack.zip", Update #9)
- License: **Creative Commons Zero v1.0 Universal (CC0)**, stated on the itch.io page ("Asset license: Creative Commons Zero v1.0 Universal") and in the pack's `LICENSE.txt` / `README.md` (copied to `web/render/assets/LICENSE-NinjaAdventure-CC0.txt`). Attribution not required; credited here anyway.
- Files used live in `web/render/assets/` (tiles, characters, facesets, FX, UI, icons, the NinjaAdventure pixel font).
- Local derivatives (same CC0 terms):
  - `tiles/TilesetReliefGrass.png`: `TilesetRelief.png` with the snowy plateau tops recoloured to grass.
  - `ui/frame_dark.png`, `ui/frame_paper.png`: `nine_path_panel*.png` with a flat interior for CSS 9-slice panels.

Character casting: Bosse = Hunter, Viktor = Noble, Mira = Cavegirl2, Grim = Villager2, Sten = Monk, anyone else = Villager.

## Audio (pixel-art renderer)

All audio is CC0 / public domain and free to redistribute. No ElevenLabs or paid/AI-generated sounds are used. Files live in `web/render/assets/audio/` (re-encoded to mono Ogg Vorbis, except `music.ogg` which stays stereo).

### Ninja Adventure – Asset Pack (CC0) — Pixel-boy and AAA

Same pack and license as the art, above. Copied from `Audio/` in the official zip (Update #9, 2026-12-05).

| File | Source in the pack | Used for |
|---|---|---|
| `pickaxe.ogg` | `Audio/Sounds/Hit & Impact/Impact2.wav` | Mining |
| `campfire.ogg` | `Audio/Sounds/Elemental/Fire2.wav` (short fade so it loops cleanly) | Campfire loop, volume by distance |
| `bird.ogg` | `Audio/Sounds/Creature/Bird.wav` | Daytime bird chirps |
| `wind.ogg` | `Audio/Sounds/Ambient/Wind.wav` | Soft wind bed |
| `river.ogg` | `Audio/Sounds/Ambient/River.wav` | Lake ambience, volume by distance |
| `music.ogg` | `Audio/Musics/5 - Peaceful.ogg` | Soft music loop |
| `ui-click.ogg` | `Audio/Sounds/Menu/Move1.wav` | UI click |
| `ui-send.ogg` | `Audio/Sounds/Menu/Accept4.wav` | Send order |
| `raid.ogg` | `Audio/Sounds/Alert/Alert.wav` | Raid alarm sting |
| `success.ogg` | `Audio/Jingles/Success1.wav` | Success / caravan goal met |
| `fail.ogg` | `Audio/Jingles/GameOver2.wav` | Fail / theft |

### Kenney RPG Audio (CC0) — Kenney Vleugels (kenney.nl)

- Source: https://kenney.nl/assets/rpg-audio (CC0 1.0; license copy at `web/render/assets/audio/LICENSE-Kenney-RPG-Audio-CC0.txt`)
- Attribution not required; credited here anyway.

| File | Source in the pack | Used for |
|---|---|---|
| `step-1.ogg` … `step-5.ogg` | `footstep00/02/04/06/08.ogg` | Footsteps |
| `axe.ogg` | `chop.ogg` | Axe / chopping / building |
| `paper.ogg` | `bookFlip1.ogg` | Opening the away report |

### Other CC0

| File | Source | License | Used for |
|---|---|---|---|
| `crickets.ogg` | [Crickets Ambient Noise – loopable](https://opengameart.org/content/crickets-ambient-noise-loopable) by Wolfgang_ / Ted Kerr, downloaded 2026-12-05 (`crickets.mp3`) | CC0 | Night ambience loop |
| `horn.ogg` | [Trumpet Fanfare](https://opengameart.org/content/trumpet-fanfare) by Graciano Choc (Bz.gamedev), downloaded 2026-12-05 (`castlefanfare.ogg`) | CC0 | Caravan horn |

No paid or AI-generated assets are used.
