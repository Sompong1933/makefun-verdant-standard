# makefun-verdant-standard

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Sompong1933/makefun-verdant-standard/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Sompong1933/makefun-verdant-standard/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**VERDANT STANDARD — The Orchard War** is a complete, original turn-based tactics game: a three-mission campaign (the Broken Ford, the Ruins of the Glasshouse, and the Blight King) on hand-drawn 12×9 battlefields.

Five heroes — **Knight, Archer, Mage, Cleric, Scout** — each with a signature ability: Shield Bash (stun), Thorn Volley (3×3 arrows), Ember Nova (3×3 blast that scorches the ground), Mend (heal + cleanse), and Viper Fang (poison). Against them: Thorn Brutes, Bramble Skirmishers, Rot Hexers, armoured Hollow Wardens, and the **Blight King**, whose Blight Nova punishes clustered heroes.

There is no "player phase": **every unit acts on its own initiative** (speed + a die, re-rolled each round), with the whole turn-order queue shown in the sidebar. Terrain matters — orchard groves grant cover, hills give +damage and +range, a moss shrine heals its holder, rivers and ruin walls block movement — and defenders counterattack, so positioning is everything. The enemy AI scores every reachable tile by reach, target value, cover and safety. All art is drawn in canvas code and every sound is synthesised with WebAudio — no libraries, no assets, no network requests, no build step.

## Controls

- **Mouse** — click a blue tile to move (the path is drawn), a red foe to attack, gold tiles for abilities; sidebar buttons work too
- **Arrow keys / WASD + Enter** — move the cursor and confirm · **Tab** — jump to a target in range
- **Q** — signature ability · **E** — wait / end turn · **H** — field manual · **M** — mute · **R** — restart mission

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is static files under `game/` and plays offline.

---

<sub>Entered on [make.fun](https://make.fun/?ref=qinoy-cow&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
