import type { CopyChange } from './domain/types.ts';
import { cardName } from './names.ts';
import { usePrefs } from './store.ts';

const en = {
  addToken: 'Add token', untapStep: 'Untap step', endTurn: 'End turn', attack: 'Attack', effects: 'Effects', board: 'Whole board', boardShort: 'Board',
  undo: 'Undo', redo: 'Redo', menu: 'Menu', history: 'History', share: 'Show to opponents', settings: 'Settings', newGame: 'New game', fullscreen: 'Full screen',
  all: 'All', tap: 'Tap', untap: 'Untap', more: 'More', close: 'Close', done: 'Done', cancel: 'Cancel', set: 'Set', remove: 'Remove', back: 'Back',
  scopeHint: 'How many tokens the buttons affect: {n}', of: '{n} of {m}',
  tokens: 'tokens', turn: 'Turn {n}', created: 'Created', died: 'Died', sacrificed: 'Sacrificed', thisTurn: 'This turn', creatures: 'Creatures', artifacts: 'Artifacts',
  emptyText: 'Search for a token, look one up by the card that makes it, or import your deck.', importDeck: 'Import deck',
  sick: 'Summoning sick', phasedOut: 'Phased out', dies: 'Dies', diesT: 'Toughness 0', diesD: 'Lethal damage', legendRule: 'Legend rule', buryAll: 'Dying: {n}', bury: 'Put into graveyard',
  damage: 'Damage', leaveSac: 'Sacrifice at end of turn', leaveExile: 'Exile at end of turn', pinned: 'Kept apart',
  // add dialog
  tabToken: 'Token', tabSource: 'By card', tabCard: 'Copy a card', tabDeck: 'Decks', tabCustom: 'Custom',
  searchToken: 'Name, type, 2/2 or rules text', searchSource: 'Card that makes the token', searchCard: 'Any permanent, English or German',
  favourites: 'Favourites', recent: 'Recent', common: 'Common tokens', noHits: 'No token matches “{q}”.', noSource: 'No card matches “{q}” in the local index.', askScryfall: 'Ask Scryfall',
  noTokens: '{name} does not make tokens according to Scryfall.', searching: 'Searching', offline: 'Scryfall cannot be reached. Token search keeps working offline; copies of cards need a connection.',
  cardHint: 'For populate-style and clone effects: search the card that is being copied.',
  makes: 'Makes', amount: 'Amount', print: 'Print', allPrints: 'All prints', startFace: 'Enters as', baseSize: 'Base P/T', printed: 'Printed', counters: 'Counters', entersWith: 'Enters with',
  tapped: 'Tapped', attacking: 'Tapped and attacking', haste: 'Haste', applyFx: 'Apply effects', atEnd: 'At end of turn', stays: 'Stays', sacrifice: 'Sacrifice', exile: 'Exile',
  finalNumber: 'Final number', createN: 'Create {n} tokens', create1: 'Create 1 token', plus: 'plus {n} {name}', entersToast: '{n} created',
  copyAs: 'Copy with changes', notLegendary: 'Not legendary', embalm: 'Embalm', eternalize: 'Eternalize', offspring: 'Offspring', addTypes: 'Additional types', colour: 'Colour', asOriginal: 'As original',
  customName: 'Name', customType: 'Type', customText: 'Rules text', power: 'Power', toughness: 'Toughness', colours: 'Colours', useCustom: 'Continue',
  deckPaste: 'Paste a decklist (the text export of your deck site or app, or one name per line) or a deck link from Manahoard', deckName: 'Deck name', deckRead: 'Find tokens', deckReading: 'Reading {n} cards', deckNone: 'No tokens found in this list.',
  backTo: 'Back to Manahoard', toHoard: 'Open Manahoard', toHoardApp: 'Open Manahoard from your home screen. Installed apps keep their own data on iPhone and iPad, so a link from here would show an empty collection.',
  privacy: 'Privacy', privacyText: 'Boards, decks and settings are stored only in your browser. There are no accounts, no cookies, no analytics and no advertising. For technical reasons, two services see your IP address: GitHub Pages delivers the app (GitHub, Inc., USA), and Scryfall delivers card data and pictures (Scryfall, LLC, USA) and can see which ones are loaded. A shared board is inside the link itself and passes through no server of this app.', pasteDeck: 'Paste deck from Manahoard', pasteEmpty: 'There is nothing to paste. Copy the deck in Manahoard first.', pasteDenied: 'The browser did not allow pasting. Paste into the field below instead.', deckLinkBad: 'This deck link cannot be read.', deckMissing: 'Not recognised', deckFx: 'Also found: {n} effects. They are waiting, switched off, under “Effects”.', deckDelete: 'Delete deck', deckNew: 'New deck', deckEmpty: 'Import a decklist and every token it can make is one touch away.',
  // detail
  pumpEot: 'Until end of turn', addCounter: 'Add counter', otherCounter: 'Other counter', keywords: 'Keywords', permanent: 'Permanent', eot: 'Until end of turn', copyThis: 'Create copy', copyHint: 'Populate: without counters and boosts, with token effects',
  state: 'State', pin: 'Keep apart', animated: 'Creature until end of turn', transform: 'Transform', rules: 'Rules text', noRules: 'No rules text',
  bounce: 'Leaves otherwise', removeTitle: 'Remove', changePrint: 'Change print', gone: 'This stack is no longer on the board.', withFx: 'Use counter effects',
  setCount: 'Change amount', deleteDigit: 'Delete last digit', setCountHint: 'Corrects the number without token effects.', theyDied: 'They died', justRemove: 'Just remove', scopeTitle: 'How many tokens?',
  // effects
  fxTokens: 'Tokens ×{n}', fxSearch: 'Card name, e.g. Doubling Season', fxOwn: 'Own bonus', fxCopies: 'Copies', fxAdd: 'Add', fxEmpty: 'Add doublers, counter effects and bonuses. They apply when tokens are created and to the values shown.',
  fxPaper: 'On paper', fxPaperHint: 'Count for tokens such as Constructs, and for X.', fxSub: 'Creature type (optional)', fxFilterAll: 'all creatures',
  dToken: '×{n} tokens', dTokenAdd: '+{n} token', dCounter: '×{n} counters', dCounterAdd: '{n} counter', dTrio: 'Clue, Food and Treasure together', dExtraE: 'plus one {name}', dExtraT: 'plus one {name} for each', dSwap: 'becomes {name}', dEtb: '+1/+1 counter on each creature per creature entering',
  // actions
  actWho: 'Affects', whoAll: 'All creatures', whoAttack: 'Attackers', whoEverything: 'All tokens', affects: '{n} tokens affected',
  pump: 'Boost until end of turn', pumpX: 'X = creatures ({n})', applyBonus: 'Apply bonus', putCounters: 'Put counters', proliferate: 'Proliferate', prolifHint: 'One more of each kind on every token with counters.',
  wipe: 'Board wipe', destroy: 'Destroy', dealDamage: 'Deal damage', shrink: '−X/−X', wiped: '{n} died', phaseOut: 'Phase out', tapAll: 'Tap all', untapAll: 'Untap all',
  // combat
  opponent: 'Opponent {n}', attackAll: 'All attack', chooseAttackers: 'Touch attackers', noAttackers: 'No token can attack.', attackGo: 'Attack with {n}', losses: 'Touch attackers that die', endCombat: 'End combat', flyingN: '{n} flying', trampleN: '{n} trample', infectN: '{n} infect', dmgN: '{n} damage',
  // settings
  theme: 'Appearance', system: 'System', light: 'Light', dark: 'Dark', oled: 'OLED black', language: 'Language', awake: 'Keep screen on', opponents: 'Opponents', tokenData: 'Token data', tokenCount: '{n} tokens, as of {d}', builtIn: '{n} built-in tokens', refresh: 'Update now', refreshing: 'Loading {n} of {m}', refreshFail: 'Scryfall could not be reached.',
  app: 'App', version: 'Version of {d}', viewport: 'Window {w} × {h}, page {pw} × {ph}{fix}, screen {sw} × {sh} {o}, board {bw} × {bh}, zoom {z}', clearCache: 'Clear cache and reload', clearHint: 'Fetches app, token data and images again. Board, decks and settings stay.', clearing: 'Clearing', clearOffline: 'No connection to the app. Nothing was cleared.',
  backup: 'Backup', export: 'Save file', import: 'Load file', importBad: 'This file is not an Overboard backup.', keepFx: 'Keep effects', newGameText: 'Clears every board. Decks and favourites stay, and you can undo it.',
  legal: 'Card data and images come from Scryfall, which does not endorse this app. Overboard is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Other names and trademarks belong to their owners.', licenses: 'Licences',
  // share
  shareText: 'Opponents scan this to see your board as it is now. It does not update by itself.', copyLink: 'Copy link', copied: 'Link copied', shareBig: 'The board is too large for one code. Send the link instead.', shareView: 'Board as of {d}', shareLocal: 'This address only works on this device. Open the app from its public address so others can scan it.',
  historyEmpty: 'Nothing to undo yet.', historyHint: 'Touch an entry to go back to before it.',
  copy: 'Copy', baseTag: 'base {pt}',
  update: 'A new version is ready.', reload: 'Reload',
  hTap: '{name}: tapped {n}', hUntap: '{name}: untapped {n}', hCounter: '{name}: {c}', hRemove: '{name}: {n} removed', hDie: '{name}: {n} died', hSac: '{name}: {n} sacrificed', hCreate: '{n} {name} created', hChange: '{name} changed', hCount: '{name}: amount {n}', hFx: 'Effects changed', hAttack: 'Attack declared', hCombat: 'Combat ended',
  // several players
  player: 'Player {n}', life: 'Life', lifeLess: '1 life less', lifeMore: '1 life more', clear: 'Clear', madeBy: 'From {name}', customSub: 'Subtypes, e.g. Zombie Knight',
  attackWhom: 'Attacked player', partOf: '{n} of {m} attack', ofAll: 'of {m}', fewer: 'One attacker less', moreOf: 'One attacker more', half: 'Half', setAttackers: 'Choose how many attack', setupHint: 'Players, seats and counters',
  erase: 'Delete', keyboard: 'Keyboard', shift: 'Capitals', space: 'Space', hideKeys: 'Hide keyboard', worstCmd: 'Highest commander damage', monarch: 'Monarch', initiative: 'Initiative',
  myCounters: 'My counters', cancelAttack: 'Cancel attack', createShort: 'Create', f_life: 'Life', f_cmd: 'Commander damage', f_poison: 'Poison', f_energy: 'Energy', f_xp: 'Experience',
  f_rad: 'Rad', f_tax: 'Commander tax', f_speed: 'Speed', f_storm: 'Storm', f_mono: 'Monarch and initiative', f_day: 'Day and night', taxHint: '+{n} mana', poisonHint: '10 is lethal',
  speedHint: '4 at most', stormHint: 'back to 0 each turn', cmdHint: 'Commander damage also comes off the life total.', hCmd: 'Commander damage from {name}',
  cmdFrom: 'Commander damage from {name}', you: 'You', hubLabel: 'Turn {n}, {name} is playing. End turn', endShort: 'end', hTurn: 'End of turn {n}',
  yourTurn: 'Your turn, everything untapped', seatOf: 'Seat of {name}', isOut: '{name} is out of the game', backIn: 'Back into the game', askEnd: 'End the turn?',
  askOpen: 'Damage is still open:', askLoose: 'The attack is not confirmed and would be cancelled.', takeAll: 'Take it', dropAll: 'Drop it', attacksYou: '{name} attacks you',
  bodiesN: '{n} creatures', takeDamage: 'Take {n}', settled: 'Done', waveOff: 'Drop the damage', waved: 'Damage dropped', hTaken: '{n} damage from {name}',
  hWaved: 'Damage from {name} dropped', lost_life: 'No life left', lost_poison: '10 poison counters', lost_cmd: '21 damage from one commander',
  leavesWithYou: 'Your tokens leave the game with you.', playOn: 'Keep playing', leaveGame: 'Leave the game', aimed: 'Target: {n} damage', aimHere: 'Attack here',
  untapAllMine: 'Untap everything', effectsHint: 'Doublers, bonuses', boardHint: 'Boosts, counters, board wipe', stepsN: '{n} steps', profile: 'Name, colour, deck', noDeck: 'No deck',
  forAll: 'For everybody', newGameHint: 'Players, seats, counters', features: 'Choose counters', featuresHint: 'Life, poison, energy and more',
  featuresLater: 'You can also switch counters on during the game.', isDay: 'It is day', isNight: 'It is night', startDay: 'Day begins', toggleHint: 'Touch to change',
  playerColour: 'Colour', colourTaken: 'taken, will be swapped', deckForTokens: 'Deck for the tokens', decksLater: 'You can import a deck at any time under “Add token”.', c_0: 'Green',
  c_1: 'Teal', c_2: 'Blue', c_3: 'Violet', c_4: 'Pink', c_5: 'Orange', c_6: 'Ochre', c_7: 'Brown', playersHere: 'Players at this screen',
  tooSmall: 'Three or four players need a larger screen, such as a tablet.', places: 'Seats', shapePair: 'Two on each side', shapeThree: 'Two and one', shapeTwo: 'Face to face',
  shapeCross: 'One on each side', shapeSame: 'All upright', shapeSide: 'Side by side', whoWhere: 'Who sits where', whoWhereHint: 'Touch a seat for name, colour and deck',
  seatSetup: 'Set up the seat of {name}', startLife: 'Starting life', keepBoards: 'Keep playing with the same boards', keepBoardsHint: 'Only changes seats, names and counters.',
  hSeats: 'Seats changed', drawFirst: 'Draw starting player', startGame: 'Start game', applySeats: 'Apply', youStart: 'You start',
};

const de: typeof en = {
  addToken: 'Token hinzufügen', untapStep: 'Enttappen', endTurn: 'Zug beenden', attack: 'Angriff', effects: 'Effekte', board: 'Ganzes Board', boardShort: 'Board',
  undo: 'Rückgängig', redo: 'Wiederholen', menu: 'Menü', history: 'Verlauf', share: 'Gegnern zeigen', settings: 'Einstellungen', newGame: 'Neues Spiel', fullscreen: 'Vollbild',
  all: 'Alle', tap: 'Tappen', untap: 'Enttappen', more: 'Mehr', close: 'Schließen', done: 'Fertig', cancel: 'Abbrechen', set: 'Setzen', remove: 'Entfernen', back: 'Zurück',
  scopeHint: 'Für so viele Tokens gelten die Tasten: {n}', of: '{n} von {m}',
  tokens: 'Tokens', turn: 'Zug {n}', created: 'Erzeugt', died: 'Gestorben', sacrificed: 'Geopfert', thisTurn: 'Dieser Zug', creatures: 'Kreaturen', artifacts: 'Artefakte',
  emptyText: 'Such ein Token, finde es über die Karte, die es erzeugt, oder importiere dein Deck.', importDeck: 'Deck importieren',
  sick: 'Einsatzverzögerung', phasedOut: 'Ausgephast', dies: 'Stirbt', diesT: 'Widerstandskraft 0', diesD: 'Tödlicher Schaden', legendRule: 'Legendenregel', buryAll: 'Sterben: {n}', bury: 'Auf den Friedhof',
  damage: 'Schaden', leaveSac: 'Am Zugende opfern', leaveExile: 'Am Zugende ins Exil', pinned: 'Getrennt gehalten',
  tabToken: 'Token', tabSource: 'Über Karte', tabCard: 'Karte kopieren', tabDeck: 'Decks', tabCustom: 'Eigenes',
  searchToken: 'Name, Typ, 2/2 oder Regeltext', searchSource: 'Karte, die das Token erzeugt', searchCard: 'Beliebige bleibende Karte, deutsch oder englisch',
  favourites: 'Favoriten', recent: 'Zuletzt', common: 'Häufige Tokens', noHits: 'Kein Token passt zu „{q}“.', noSource: 'Im lokalen Index passt keine Karte zu „{q}“.', askScryfall: 'Scryfall fragen',
  noTokens: '{name} erzeugt laut Scryfall keine Tokens.', searching: 'Suche läuft', offline: 'Scryfall ist nicht erreichbar. Die Tokensuche geht offline weiter, Kopien von Karten brauchen eine Verbindung.',
  cardHint: 'Für Klon- und Kopiereffekte: Such die Karte, die kopiert wird.',
  makes: 'Erzeugt', amount: 'Anzahl', print: 'Druck', allPrints: 'Alle Drucke', startFace: 'Kommt als', baseSize: 'Basis-P/T', printed: 'Aufgedruckt', counters: 'Marken', entersWith: 'Kommt mit',
  tapped: 'Getappt', attacking: 'Getappt und angreifend', haste: 'Eile', applyFx: 'Effekte anwenden', atEnd: 'Am Zugende', stays: 'Bleibt', sacrifice: 'Opfern', exile: 'Exil',
  finalNumber: 'Endgültige Zahl', createN: '{n} Tokens erzeugen', create1: '1 Token erzeugen', plus: 'plus {n} {name}', entersToast: '{n} erzeugt',
  copyAs: 'Kopie mit Änderungen', notLegendary: 'Nicht legendär', embalm: 'Embalm', eternalize: 'Eternalize', offspring: 'Offspring', addTypes: 'Zusätzliche Typen', colour: 'Farbe', asOriginal: 'Wie Original',
  customName: 'Name', customType: 'Typ', customText: 'Regeltext', power: 'Stärke', toughness: 'Widerstandskraft', colours: 'Farben', useCustom: 'Weiter',
  deckPaste: 'Deckliste einfügen (den Text-Export deiner Deck-Seite oder App, oder ein Name pro Zeile) oder einen Deck-Link aus Manahoard', deckName: 'Deckname', deckRead: 'Tokens finden', deckReading: '{n} Karten werden gelesen', deckNone: 'In dieser Liste wurden keine Tokens gefunden.',
  backTo: 'Zurück zu Manahoard', toHoard: 'Manahoard öffnen', toHoardApp: 'Öffne Manahoard über das Symbol auf dem Home-Bildschirm. Installierte Apps haben auf iPhone und iPad eigene Daten, ein Link von hier würde eine leere Sammlung zeigen.',
  privacy: 'Datenschutz', privacyText: 'Spielfelder, Decks und Einstellungen liegen nur in deinem Browser. Es gibt keine Konten, keine Cookies, keine Analyse und keine Werbung. Zwei Dienste sehen technisch bedingt deine IP-Adresse: GitHub Pages liefert die App aus (GitHub, Inc., USA), Scryfall Kartendaten und Bilder (Scryfall, LLC, USA) und kann sehen, welche geladen werden. Ein geteiltes Spielfeld steckt im Link selbst und läuft über keinen Server dieser App.', pasteDeck: 'Deck aus Manahoard einfügen', pasteEmpty: 'Es gibt nichts einzufügen. Kopier das Deck zuerst in Manahoard.', pasteDenied: 'Der Browser hat das Einfügen nicht erlaubt. Füg es stattdessen unten ins Feld ein.', deckLinkBad: 'Dieser Deck-Link lässt sich nicht lesen.', deckMissing: 'Nicht erkannt', deckFx: 'Außerdem gefunden: {n} Effekte. Sie liegen ausgeschaltet unter „Effekte“ bereit.', deckDelete: 'Deck löschen', deckNew: 'Neues Deck', deckEmpty: 'Importiere eine Deckliste, dann liegt jedes Token daraus einen Fingertipp entfernt.',
  pumpEot: 'Bis zum Zugende', addCounter: 'Marke dazu', otherCounter: 'Andere Marke', keywords: 'Schlüsselwörter', permanent: 'Dauerhaft', eot: 'Bis zum Zugende', copyThis: 'Kopie erzeugen', copyHint: 'Populate: ohne Marken und Boni, mit Token-Effekten',
  state: 'Zustand', pin: 'Getrennt halten', animated: 'Kreatur bis zum Zugende', transform: 'Transformieren', rules: 'Regeltext', noRules: 'Kein Regeltext',
  bounce: 'Verlässt es anders', removeTitle: 'Entfernen', changePrint: 'Druck ändern', gone: 'Dieser Stapel liegt nicht mehr auf dem Board.', withFx: 'Marken-Effekte nutzen',
  setCount: 'Anzahl ändern', deleteDigit: 'Letzte Ziffer löschen', setCountHint: 'Korrigiert die Zahl ohne Token-Effekte.', theyDied: 'Gestorben', justRemove: 'Nur entfernen', scopeTitle: 'Wie viele Tokens?',
  fxTokens: 'Tokens ×{n}', fxSearch: 'Kartenname, z. B. Doubling Season', fxOwn: 'Eigener Bonus', fxCopies: 'Anzahl', fxAdd: 'Hinzufügen', fxEmpty: 'Füge Verdoppler, Marken-Effekte und Boni hinzu. Sie gelten beim Erzeugen und für die angezeigten Werte.',
  fxPaper: 'Auf Papier', fxPaperHint: 'Zählen für Tokens wie Konstrukte und für X.', fxSub: 'Kreaturentyp (optional)', fxFilterAll: 'alle Kreaturen',
  dToken: '×{n} Tokens', dTokenAdd: '+{n} Token', dCounter: '×{n} Marken', dCounterAdd: '{n} Marke', dTrio: 'Hinweis, Speise und Schatz zusammen', dExtraE: 'dazu ein {name}', dExtraT: 'dazu je ein {name}', dSwap: 'wird zu {name}', dEtb: '+1/+1-Marke auf jede Kreatur pro Kreatur, die ins Spiel kommt',
  actWho: 'Betrifft', whoAll: 'Alle Kreaturen', whoAttack: 'Angreifer', whoEverything: 'Alle Tokens', affects: '{n} Tokens betroffen',
  pump: 'Bonus bis zum Zugende', pumpX: 'X = Kreaturen ({n})', applyBonus: 'Bonus anwenden', putCounters: 'Marken legen', proliferate: 'Wuchern', prolifHint: 'Eine weitere Marke jeder Sorte auf jedes Token mit Marken.',
  wipe: 'Board Wipe', destroy: 'Zerstören', dealDamage: 'Schaden zufügen', shrink: '−X/−X', wiped: '{n} gestorben', phaseOut: 'Ausphasen', tapAll: 'Alle tappen', untapAll: 'Alle enttappen',
  opponent: 'Gegner {n}', attackAll: 'Alle angreifen', chooseAttackers: 'Angreifer antippen', noAttackers: 'Kein Token kann angreifen.', attackGo: 'Mit {n} angreifen', losses: 'Sterbende Angreifer antippen', endCombat: 'Kampf beenden', flyingN: '{n} fliegend', trampleN: '{n} Trampel', infectN: '{n} Infect', dmgN: '{n} Schaden',
  theme: 'Darstellung', system: 'System', light: 'Hell', dark: 'Dunkel', oled: 'OLED-Schwarz', language: 'Sprache', awake: 'Bildschirm anlassen', opponents: 'Gegner', tokenData: 'Tokendaten', tokenCount: '{n} Tokens, Stand {d}', builtIn: '{n} eingebaute Tokens', refresh: 'Jetzt aktualisieren', refreshing: '{n} von {m} geladen', refreshFail: 'Scryfall war nicht erreichbar.',
  app: 'App', version: 'Version vom {d}', viewport: 'Fenster {w} × {h}, Seite {pw} × {ph}{fix}, Bildschirm {sw} × {sh} {o}, Board {bw} × {bh}, Zoom {z}', clearCache: 'Cache leeren und neu laden', clearHint: 'Holt App, Tokendaten und Bilder neu. Board, Decks und Einstellungen bleiben.', clearing: 'Wird geleert', clearOffline: 'Keine Verbindung zur App. Es wurde nichts gelöscht.',
  backup: 'Sicherung', export: 'Datei sichern', import: 'Datei laden', importBad: 'Diese Datei ist keine Overboard-Sicherung.', keepFx: 'Effekte behalten', newGameText: 'Räumt alle Boards ab. Decks und Favoriten bleiben, und du kannst es rückgängig machen.',
  legal: 'Kartendaten und Bilder stammen von Scryfall; Scryfall steht nicht hinter dieser App. Overboard is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Zu Deutsch: ein inoffizielles Fan-Projekt, von Wizards weder genehmigt noch unterstützt. Andere Namen und Marken gehören ihren Inhabern.', licenses: 'Lizenzen',
  shareText: 'Gegner scannen den Code und sehen dein Board, wie es gerade ist. Es aktualisiert sich nicht von selbst.', copyLink: 'Link kopieren', copied: 'Link kopiert', shareBig: 'Das Board ist zu groß für einen Code. Schick stattdessen den Link.', shareView: 'Board, Stand {d}', shareLocal: 'Diese Adresse funktioniert nur auf diesem Gerät. Öffne die App unter ihrer öffentlichen Adresse, damit andere scannen können.',
  historyEmpty: 'Noch nichts zum Rückgängigmachen.', historyHint: 'Tipp auf einen Eintrag, um vor ihn zurückzugehen.',
  copy: 'Kopie', baseTag: 'Basis {pt}',
  update: 'Eine neue Version ist bereit.', reload: 'Neu laden',
  hTap: '{name}: {n} getappt', hUntap: '{name}: {n} enttappt', hCounter: '{name}: {c}', hRemove: '{name}: {n} entfernt', hDie: '{name}: {n} gestorben', hSac: '{name}: {n} geopfert', hCreate: '{n} {name} erzeugt', hChange: '{name} geändert', hCount: '{name}: Anzahl {n}', hFx: 'Effekte geändert', hAttack: 'Angriff erklärt', hCombat: 'Kampf beendet',
  player: 'Spieler {n}', life: 'Lebenspunkte', lifeLess: '1 Lebenspunkt weniger', lifeMore: '1 Lebenspunkt mehr', clear: 'Leeren', madeBy: 'Von {name}',
  customSub: 'Untertypen, z. B. Zombie Ritter', attackWhom: 'Angegriffener Spieler', partOf: '{n} von {m} greifen an', ofAll: 'von {m}', fewer: 'Ein Angreifer weniger',
  moreOf: 'Ein Angreifer mehr', half: 'Hälfte', setAttackers: 'Anzahl der Angreifer wählen', setupHint: 'Spieler, Plätze und Zähler', erase: 'Löschen', keyboard: 'Tastatur', shift: 'Großbuchstaben', space: 'Leertaste', hideKeys: 'Tastatur schließen',
  worstCmd: 'Höchster Commander-Schaden', monarch: 'Monarch', initiative: 'Initiative', myCounters: 'Meine Zähler', cancelAttack: 'Angriff abbrechen', createShort: 'Erzeugen',
  f_life: 'Lebenspunkte', f_cmd: 'Commander-Schaden', f_poison: 'Gift', f_energy: 'Energie', f_xp: 'Erfahrung', f_rad: 'Verstrahlung', f_tax: 'Commander-Steuer', f_speed: 'Tempo',
  f_storm: 'Storm', f_mono: 'Monarch und Initiative', f_day: 'Tag und Nacht', taxHint: '+{n} Mana', poisonHint: '10 ist tödlich', speedHint: 'höchstens 4', stormHint: 'jeden Zug wieder 0',
  cmdHint: 'Commander-Schaden zieht die Lebenspunkte gleich mit ab.', hCmd: 'Commander-Schaden von {name}', cmdFrom: 'Commander-Schaden von {name}', you: 'Du',
  hubLabel: 'Zug {n}, {name} ist dran. Zug beenden', endShort: 'beenden', hTurn: 'Ende von Zug {n}', yourTurn: 'Du bist dran, alles enttappt', seatOf: 'Platz von {name}',
  isOut: '{name} ist ausgeschieden', backIn: 'Zurück ins Spiel', askEnd: 'Zug beenden?', askOpen: 'Schaden ist noch offen:',
  askLoose: 'Der Angriff ist nicht bestätigt und würde abgebrochen.', takeAll: 'Abziehen', dropAll: 'Verwerfen', attacksYou: '{name} greift dich an', bodiesN: '{n} Kreaturen',
  takeDamage: '{n} nehmen', settled: 'Erledigt', waveOff: 'Schaden verwerfen', waved: 'Schaden verworfen', hTaken: '{n} Schaden von {name}', hWaved: 'Schaden von {name} verworfen',
  lost_life: 'Keine Lebenspunkte mehr', lost_poison: '10 Giftmarken', lost_cmd: '21 Schaden von einem Commander', leavesWithYou: 'Deine Tokens verlassen das Spiel mit dir.',
  playOn: 'Weiterspielen', leaveGame: 'Ausscheiden', aimed: 'Ziel: {n} Schaden', aimHere: 'Hier angreifen', untapAllMine: 'Alles enttappen', effectsHint: 'Verdoppler, Boni',
  boardHint: 'Bonus, Marken, Board Wipe', stepsN: '{n} Schritte', profile: 'Name, Farbe, Deck', noDeck: 'Ohne Deck', forAll: 'Für alle am Tisch', newGameHint: 'Spieler, Plätze, Zähler',
  features: 'Zähler wählen', featuresHint: 'Leben, Gift, Energie und mehr', featuresLater: 'Du kannst Zähler auch mitten im Spiel zuschalten.', isDay: 'Es ist Tag', isNight: 'Es ist Nacht',
  startDay: 'Es wird Tag', toggleHint: 'Antippen zum Wechseln', playerColour: 'Farbe', colourTaken: 'schon vergeben, wird getauscht', deckForTokens: 'Deck für die Tokens',
  decksLater: 'Ein Deck kannst du jederzeit unter „Token hinzufügen“ importieren.', c_0: 'Grün', c_1: 'Petrol', c_2: 'Blau', c_3: 'Violett', c_4: 'Pink', c_5: 'Orange', c_6: 'Ocker',
  c_7: 'Braun', playersHere: 'Spieler an diesem Bildschirm', tooSmall: 'Für drei oder vier Spieler braucht es einen größeren Bildschirm, etwa ein Tablet.', places: 'Plätze',
  shapePair: 'Zwei je Seite', shapeThree: 'Zwei und einer', shapeTwo: 'Gegenüber', shapeCross: 'Jeder an einer Seite', shapeSame: 'Alle aufrecht', shapeSide: 'Nebeneinander',
  whoWhere: 'Wer sitzt wo', whoWhereHint: 'Platz antippen für Name, Farbe und Deck', seatSetup: 'Platz von {name} einrichten', startLife: 'Lebenspunkte zu Beginn',
  keepBoards: 'Mit den jetzigen Boards weiterspielen', keepBoardsHint: 'Ändert nur Plätze, Namen und Zähler.', hSeats: 'Plätze geändert', drawFirst: 'Startspieler auslosen',
  startGame: 'Spiel starten', applySeats: 'Übernehmen', youStart: 'Du fängst an',
};

export type Key = keyof typeof en;

export const locale = (): 'de' | 'en' => {
  const l = usePrefs.getState().lang;
  if (l !== 'system') return l;
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en';
};

/** The tree is remounted when the language changes, so a plain function is enough. */
export function t(key: Key, vars: Record<string, string | number> = {}): string {
  const s = (locale() === 'de' ? de : en)[key];
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

const KW_DE: Record<string, string> = {
  flying: 'Fliegend', 'first strike': 'Erstschlag', 'double strike': 'Doppelschlag', deathtouch: 'Todesberührung', haste: 'Eile', hexproof: 'Fluchsicher',
  indestructible: 'Unzerstörbar', lifelink: 'Lebensverknüpfung', menace: 'Bedrohlich', reach: 'Reichweite', trample: 'Trampelschaden', vigilance: 'Wachsamkeit', defender: 'Verteidiger',
  unblockable: 'Unblockbar',
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const kwLabel = (k: string) => (locale() === 'de' && KW_DE[k]) || cap(k);

const COUNTER_DE: Record<string, string> = { stun: 'Betäubung', shield: 'Schild', loyalty: 'Loyalität', oil: 'Öl', charge: 'Ladung' };
export const counterLabel = (k: string) => (/^[+-]/.test(k) ? k.replace(/-/g, '−') : locale() === 'de' && KW_DE[k] ? KW_DE[k] : (locale() === 'de' && COUNTER_DE[k]) || cap(k));

export const colorName = (c: string) => COLOR_NAMES[c]?.[locale() === 'de' ? 0 : 1] ?? c;
const COLOR_NAMES: Record<string, [string, string]> = { W: ['weiß', 'white'], U: ['blau', 'blue'], B: ['schwarz', 'black'], R: ['rot', 'red'], G: ['grün', 'green'], C: ['farblos', 'colourless'] };

/** "Kopie, nicht legendär, Zombie, Basis 1/1", or null for an ordinary token. */
export function originLabel(copy: boolean, change: CopyChange | undefined, base: [number, number] | null): string | null {
  const parts = [
    copy && t('copy'),
    change?.nonlegendary && t('notLegendary').toLowerCase(),
    change?.color && COLOR_NAMES[change.color]?.[locale() === 'de' ? 0 : 1],
    change?.addTypes?.split(' ').map(cardName).join(' '),
    base && t('baseTag', { pt: base.join('/') }),
  ].filter(Boolean);
  return parts.length ? parts.join(', ').replace(/^./, (c) => c.toUpperCase()) : null;
}
