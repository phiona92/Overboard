<p align="center"><img src="public/icons/icon.svg" width="96" alt=""></p>

<h1 align="center">Overboard</h1>

<p align="center"><strong>When your board gets out of hand.</strong></p>

<p align="center"><a href="https://phiona92.github.io/Overboard/"><strong>Open Overboard</strong></a></p>

Overboard shows the tokens of your paper Commander game on a tablet or phone beside your playmat, or for up to four players on one screen in the middle of the table. Eight tokens are one tile, not eight dice. Tap three of them and the tile splits; once they are alike again, they merge.

It runs entirely in the browser, needs no account and keeps working without a connection. The interface is in English and German.

> [!NOTE]
> Overboard is vibe-coded: Claude Code wrote the code from descriptions, screenshots and feedback. Automated tests cover the rules, but expect rough edges, and trust the cards over the app if they disagree.

![A board with six stacks of tokens, resources and turn statistics along the bottom](docs/screenshots/board-light.png)

*All tokens in these pictures are invented and drawn by the app itself. In use, you see the real card images.*

## What it does

**Stacks that split.** Every tile is a pile of tokens in the same state. Choose whether a button affects all of them, one, or any number.

**Several players, one screen.** Two to four players share a tablet or a larger screen. Everybody has their own board, menus, keyboard and undo, turned towards them, and all can touch the screen at once. The button in the middle ends the turn. A phone has room for two.

![Four boards around one screen, two of them turned to the far side; Kim is asked to take 5 damage](docs/screenshots/four-players.png)

**Finding tokens.** Search by name, type, size or rules text, in English or German, by the card that makes the token, or paste a whole decklist. [Manahoard](https://phiona92.github.io/Manahoard/), the collection app next door, can send its decks over. Any permanent can be copied too, with changes such as "not legendary" or a different size. You can also make up your own tokens.

**Doublers and other effects.** Around 50 cards that change how many tokens or counters you get are built in, along with several hundred static bonuses. The app shows its maths and lets you overrule the result.

**Attacks.** Touch a card to send the whole stack, or its number to send only some, at one opponent or several. On a shared screen the damage appears in front of the player it is meant for, who takes it, corrects it for blocks or waves it off. It has to be dealt with before the turn ends.

**Life and counters, if you want them.** Life, commander damage, poison, energy, experience, rad, commander tax, speed, storm, monarch, initiative, day and night. All of them are off until you switch them on.

**The rest of the turn.** Untap step, end of turn, summoning sickness, stun and shield counters, damage, phasing, tokens that leave at end of turn, and how many creatures died this turn.

**Mistakes.** Undo and redo with a full history. Nothing dies without asking you first.

| Attack several opponents and see the damage for each | Change the whole board at once |
| --- | --- |
| ![Choosing attackers for two opponents](docs/screenshots/attack.png) | ![Dialog for boosts, counters and board wipes](docs/screenshots/whole-board.png) |

| Light, dark or true black for OLED screens | On a phone, the buttons move to the bottom |
| --- | --- |
| ![The board on a black background](docs/screenshots/board-oled.png) | <img src="docs/screenshots/phone.png" width="260" alt="The board on a phone"> |

Opponents can scan a QR code to see your board as it is at that moment. Overboard is not a rules engine.

## Use it

Open **[phiona92.github.io/Overboard](https://phiona92.github.io/Overboard/)** on your tablet or phone. There is nothing to download or set up.

To use it full screen and without a connection, add it to your home screen:

- **iPad and iPhone:** in Safari, choose Share, then "Add to Home Screen".
- **Android:** in Chrome, open the menu, then choose "Add to Home screen" or "Install app".

On iPad and iPhone, the installed app keeps its own board and decks, separate from the browser. Settings can save them to a file and load them again.

## Advanced: run it yourself

You only need this to change the code or to host your own copy. It takes [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/phiona92/Overboard.git
```

```bash
cd Overboard
```

```bash
npm install
```

```bash
npm run build
```

```bash
npm run preview -- --host
```

Open the address shown under "Network" on a tablet in the same Wi-Fi. The first build downloads about 55 MB of card data and the German card names from Scryfall. If that fails, the build still works and the app fetches its tokens on first start.

The finished app is a folder of static files, `dist/`, that any web host can serve, also from a subfolder. Installing it, using it offline and keeping the screen on only work over HTTPS or on `localhost`.

### Publish your own copy

The workflow in [.github/workflows/pages.yml](.github/workflows/pages.yml) tests, builds and publishes the app to GitHub Pages on every push to `main`, and once a week to pick up new tokens. In your fork, switch it on under Settings → Pages → Source: GitHub Actions.

### Other commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start with live reload while you change the code |
| `npm test` | Run the rules and conversion tests |
| `npm run index` | Rebuild the token data from Scryfall's daily file |
| `npm run licenses` | Update the licence texts shipped with the app |

## Your data

Your board, decks and settings stay in your browser. There is no server of its own, no tracking and no advertising. The app contacts Scryfall for card data and images. A shared board travels inside the link itself; whoever has the link can see it.

## How the code is organised

- `src/domain` holds the rules without any interface: stacks, combat, power and toughness, effects, the players at the table and where they sit.
- `src/data` talks to Scryfall and searches the token index. `german.ts` works out German token names, because Scryfall has none for tokens.
- `src/ui` contains the React components, `src/store.ts` the table, a history for each player and the settings.

Some rules decisions that are easy to miss:

- Replacement effects apply in the order that is best for you: additions first, then extra and swapped tokens, then multipliers.
- The −1 button takes a +1/+1 counter off if there is one and places a −1/−1 counter otherwise. Only +1 uses counter effects.
- Commander damage comes off the life total as well. Damage from tokens never counts as commander damage.
- "Until end of turn" ends for everybody at once, but only the next player untaps. A player who leaves takes their tokens along.
- A boost for the whole board affects the tokens that are there now. Bonuses under "Effects" also apply to later ones.

## Licence and legal

The code, the icon and the screenshots are available under the [MIT License](LICENSE). It covers only what is in this repository. The licences of the libraries and the font are in [public/licenses.txt](public/licenses.txt).

Card names, rules text, card images and symbols belong to Wizards of the Coast and the artists and are **not** covered by the MIT License. This repository contains no card images and no copy of the card database; both are loaded from Scryfall. If you host Overboard yourself, the [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) and [Scryfall's terms](https://scryfall.com/docs/api) apply to you as well. In short: keep it free to use, keep the notices, and leave the card images unaltered.

Overboard is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.

Card data and images come from [Scryfall](https://scryfall.com), which does not endorse Overboard. "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
