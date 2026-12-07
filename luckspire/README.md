# Luckspire

A mobile-first aura-rolling game for the browser. Tap **ROLL**, and every roll
can land one of **218 auras**, from *Faint* (1 in 2) up to *The Unwritten*
(1 in 10,000,000,000). You can also unlock **30 titles**. It's a single HTML file
with no dependencies and no image files. Every aura effect is drawn live
on a canvas.

## Play

Open `index.html` in any browser. On a phone, use your browser's
"Add to Home Screen" to get a full-screen app icon. Progress is saved
automatically in the browser (localStorage).

## Features

- **218 auras in 9 tiers**: Basic, Uncommon, Rare, Epic, Legendary, Mythic,
  Exalted, Glorious, Transcendent. Each one has its own colours and one of
  19 animated effect styles (flames, wings, halos, vortexes, runes, glitches…).
  Rarer tiers stack extra layers on top.
- **Luck**: each roll checks auras from rarest to most common. An aura listed
  as "1 in N" wins with a chance of luck ÷ N.
- **Weather** changes every 2½ minutes: Clear, Gale, Drizzle, Frostfall,
  Dust Storm, Meteor Shower, Blood Moon, Aurora and the very rare Static.
  Some weather boosts luck, and 70+ auras can only be rolled in a specific
  weather or at day/night (each lasts 4 minutes).
- **Cutscenes** for rare rolls. They get longer and wilder as the tier
  goes up. Tap to skip.
- **Charged rolls**: every 10th roll gets bonus luck.
- **Coins and shop**: rarer auras pay more. Spend coins on potions (luck, speed,
  Wish Vial for one ×40 roll) and permanent upgrades (Lucky Charm, Swift Gloves,
  Charge Battery, Coin Magnet, Weather Vane).
- **Index** of every aura with live previews, plus **titles** you can wear
  above your name.
- Auto-roll, sound (synthesised with WebAudio), vibration, and settings for
  cutscenes and auto-equip.

Testing tip: add `?biome=static` (or any weather id) and `&night=1` to the
URL to force a weather/time of day.

All aura names, titles, art and balance numbers here are original.
