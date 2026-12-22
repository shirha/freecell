const path = require('path');
const solve = require(path.join(__dirname, 'solver2.js'));

const RANKS = ' A23456789TJQK';
const SUITS = 'DCHS';

const BENCH_SUITE = [
  21219, 1464, 1822, 3541, 19880, 27188, 28920, 35254, 36510, 40251,
  48217, 48482, 48634, 49895, 53739, 54536, 55846, 57052, 57148, 57574,
  69686, 72210, 75739, 84351, 92374, 93750
];

const REMAINING_SUITE = [27188, 48482, 55846, 57148, 72210, 92374];

function fromId(id) {
  const s = { D: 0, C: 1, H: 2, S: 3 }[id[1]];
  const r = RANKS.indexOf(id[0]);
  return r + s * 16 + 64;
}

function asString(n) {
  return n ? RANKS[n & 15] + SUITS[(n >> 4) & 3] : '  ';
}

function dealTableau(gameno) {
  let seed = gameno;
  const deck = Array.from({ length: 52 }, (_, i) => i);
  const rand = () => {
    seed = (seed * 214013 + 2531011) % 2147483648;
    return seed >> 16;
  };

  for (let i = 51; i > 0; i--) {
    const j = rand() % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  deck.reverse();

  const tableau = Array.from({ length: 8 }, () => Array(20).fill(0));
  deck.forEach((cardIdx, n) => {
    const rank = Math.floor(cardIdx / 4) + 1;
    let suit = cardIdx % 4;
    if (suit === 0) suit = 1;
    else if (suit === 1) suit = 0;

    const id = RANKS[rank] + SUITS[suit];
    const col = n % 8;
    const row = Math.floor(n / 8) + 1;
    tableau[col][row] = fromId(id);
  });

  return tableau;
}

function formatMove(tableau, step) {
  const [sc, sr, dc, dr, tag] = step[0];
  const src = asString(tableau[sc][sr]);
  const dst = dr > 1 ? asString(tableau[dc][dr - 1])
            : dr === 1 ? 'empty'
            : dc < 4 ? 'freecell' : 'home';
  return `${src.padEnd(2)} -> ${dst.padEnd(8)} tag ${tag}, auto ${step.length}`;
}

function applyStep(tableau, step) {
  for (const [sc, sr, dc, dr] of step) {
    tableau[dc][dr] = tableau[sc][sr];
    tableau[sc][sr] = 0;
  }
}

function parseArgs(argv) {
  const opts = {
    maxNodes: 2000,
    maxDepth: 65,
    heuristic: 'tuned',
    compare: false,
    suite: false,
    remaining: false,
    quiet: false,
    games: []
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--maxnodes' && argv[i + 1]) {
      opts.maxNodes = parseInt(argv[++i], 10);
    } else if (arg === '--maxdepth' && argv[i + 1]) {
      opts.maxDepth = parseInt(argv[++i], 10);
    } else if (arg === '--heuristic' && argv[i + 1]) {
      opts.heuristic = argv[++i].toLowerCase();
    } else if (arg === '--compare') {
      opts.compare = true;
    } else if (arg === '--suite') {
      opts.suite = true;
    } else if (arg === '--remaining') {
      opts.remaining = true;
    } else if (arg === '--quiet') {
      opts.quiet = true;
    } else if (!isNaN(Number(arg))) {
      opts.games.push(Number(arg));
    }
  }

  if (opts.remaining && !opts.games.length) {
    opts.games = REMAINING_SUITE.slice();
  } else if (opts.suite && !opts.games.length) {
    opts.games = BENCH_SUITE.slice();
  } else if (!opts.games.length) {
    opts.games = [21219];
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));

if (opts.compare) {
  console.log(`Comparing OLD vs NEW vs TUNED | maxnodes=${opts.maxNodes}, maxdepth=${opts.maxDepth} | ${opts.games.length} games\n`);
  console.log('Game #   | Old Moves | New Moves | Tuned Moves | Tuned Time');
  console.log('---------+-----------+-----------+-------------+-----------');

  let oldSolved = 0, newSolved = 0, tunedSolved = 0;

  for (let idx = 0; idx < opts.games.length; idx++) {
    const gameno = opts.games[idx];
    const progressPrefix = `[${String(idx + 1).padStart(2)}/${opts.games.length}] #${gameno}`;
    process.stdout.write(`${progressPrefix} running OLD...`);

    const resOld = solve(dealTableau(gameno), {
      maxNodes: opts.maxNodes,
      maxDepth: opts.maxDepth,
      heuristic: 'old',
      quiet: true
    });

    process.stdout.write(` NEW...`);

    const resNew = solve(dealTableau(gameno), {
      maxNodes: opts.maxNodes,
      maxDepth: opts.maxDepth,
      heuristic: 'new',
      quiet: true
    });

    process.stdout.write(` TUNED...`);

    const resTuned = solve(dealTableau(gameno), {
      maxNodes: opts.maxNodes,
      maxDepth: opts.maxDepth,
      heuristic: 'tuned',
      quiet: true
    });

    process.stdout.write('\r\x1b[K');

    const mOld = resOld.result.length;
    const mNew = resNew.result.length;
    const mTuned = resTuned.result.length;
    if (mOld > 0) oldSolved++;
    if (mNew > 0) newSolved++;
    if (mTuned > 0) tunedSolved++;

    console.log(
      `${String(gameno).padEnd(8)} | ` +
      `${(mOld ? String(mOld) : 'UNSOLVED').padStart(9)} | ` +
      `${(mNew ? String(mNew) : 'UNSOLVED').padStart(9)} | ` +
      `${(mTuned ? String(mTuned) : 'UNSOLVED').padStart(11)} | ` +
      `${(resTuned.elapsed.toFixed(2) + 's').padStart(9)}`
    );
  }

  console.log('---------+-----------+-----------+-------------+-----------');
  console.log(`Solved: Old=${oldSolved}/${opts.games.length}, New=${newSolved}/${opts.games.length}, Tuned=${tunedSolved}/${opts.games.length}`);
} else {
  for (const gameno of opts.games) {
    console.log(`\n==================== GAME #${gameno} (maxnodes=${opts.maxNodes}, maxdepth=${opts.maxDepth}, heuristic=${opts.heuristic}) ====================`);
    const res = solve(dealTableau(gameno), {
      maxNodes: opts.maxNodes,
      maxDepth: opts.maxDepth,
      heuristic: opts.heuristic,
      quiet: opts.quiet
    });

    console.log(`\nMoves found: ${res.result.length} |${res.audit}`);
    if (!opts.quiet && res.result.length > 0) {
      const replay = dealTableau(gameno);
      res.result.forEach((step, idx) => {
        console.log(`${String(idx + 1).padStart(2, ' ')}. ${formatMove(replay, step)}`);
        applyStep(replay, step);
      });
    }
  }
}
