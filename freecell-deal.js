// Standard Microsoft FreeCell PRNG & Deck Deal
function dealFreeCell(gameno) {
  if (!gameno) {
    gameno = Math.floor(Math.random() * 1000000) + 1;
  }

  // Microsoft FreeCell card order:
  // Index 0..51 = AC, AD, AH, AS, 2C, 2D, 2H, 2S, ..., KC, KD, KH, KS
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
  const suits = ['C', 'D', 'H', 'S'];
  const deck = [];

  for (let r = 0; r < 13; r++) {
    for (let s = 0; s < 4; s++) {
      deck.push({ rank: ranks[r], suit: suits[s] });
    }
  }

  const cols = Array.from({ length: 8 }, () => []);
  let state = gameno >>> 0;
  let cardsLeft = 52;

  for (let i = 0; i < 52; i++) {
    state = (Math.imul(state, 214013) + 2531011) & 0x7fffffff;
    const rand = (state >>> 16) & 0x7fff;
    const idx = rand % cardsLeft;

    cols[i % 8].push(deck[idx]);
    deck[idx] = deck[cardsLeft - 1];
    cardsLeft--;
  }

  return { gameno, cols };
}

// Render board with emoji suits (U+FE0F) stacked above ranks
function formatBoard({ gameno, cols }) {
  const suitEmoji = {
    C: '\u2663\uFE0F', // ♣️
    D: '\u2666\uFE0F', // ♦️
    H: '\u2665\uFE0F', // ♥️
    S: '\u2660\uFE0F', // ♠️
  };

  const lines = [];

  // Header
  lines.push('\u2795\u{1F504}\u25C0\u25B6'); // ➕🔄◀▶
  lines.push(`gameno ${gameno}`);
  lines.push('--------');

  // Top Row: 4 FreeCells (○) + 4 HomeCells (suit on top, '.' rank placeholder below)
  lines.push(`\u25CB  \u25CB  \u25CB  \u25CB  ${suitEmoji.C} ${suitEmoji.D} ${suitEmoji.H} ${suitEmoji.S}`);
  lines.push('.  .  .  .  .  .  .  .');
  lines.push('');

  // Tableau: suit row on top of rank row
  const maxRows = Math.max(...cols.map((c) => c.length));

  for (let row = 0; row < maxRows; row++) {
    const suitRow = [];
    const rankRow = [];

    for (let col = 0; col < 8; col++) {
      const card = cols[col][row];
      if (card) {
        suitRow.push(suitEmoji[card.suit]);
        rankRow.push(card.rank.padEnd(2, ' '));
      } else {
        suitRow.push('  ');
        rankRow.push('  ');
      }
    }

    lines.push(suitRow.join(' ').trimEnd());
    lines.push(rankRow.join(' ').trimEnd());
  }

  return lines.join('\n');
}

// Example usage: node freecell_deal.js 1
const argGame = parseInt(process.argv[2], 10);
const deal = dealFreeCell(Number.isNaN(argGame) ? undefined : argGame);
console.log(formatBoard(deal));
