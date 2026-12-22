/*
./lib/node-solver.js
var gen       = require('./module-gen');
var Entry     = require('./module-entry');
var fromToken = require('./module-fromtoken');
var autoplay  = require('./module-autoplay');
var backtrack = require('./module-backtrack');
var heuristic = require('./module-heuristic');
var util      = require('./module-util'),
    message   = util.message,
    isKings   = util.isKings,
    zeroArray = util.zeroArray,
    undo      = util.undo;
*/

// global defaults (used by Web Worker when no options are passed)
var DEFAULT_MAXDEPTH = 65,
    DEFAULT_MAXNODES = 2000,
    RETRY_MAXNODES   = 10000,
    RETRY_MIN_DEPTH  = 10,
    MAXSCORE = 300,
    MAXDEPTH = DEFAULT_MAXDEPTH,
    MAXNODES = DEFAULT_MAXNODES,
    SRCCOL = 0, SRCROW = 1, DSTCOL = 2, DSTROW = 3, KING = 13,
    HOMEOFFSET = 4, MAXFREE = 4, MAXCOLS = 8, MAXROWS = 20,

    position, size, depth, found, nextstack, staged,
    loscore, midscore, hiscore, cnt, result_scores,
    activeHeuristic = heuristicTuned;

/* 
function solve (e, opts) {
  opts = opts || {};
  var res = runSearch(e, opts);

  // Retry with 10k nodes only when no explicit maxNodes was requested,
  // Pass 1 failed, and it progressed past shallow dead-ends (depth > 10)
  if (!opts.maxNodes && res.result.length === 0 && res.depth > RETRY_MIN_DEPTH) {
    if (!opts.quiet) {
      console.log('Pass 1 (' + DEFAULT_MAXNODES + ' nodes) failed at depth=' + res.depth + ' — retrying with maxNodes=' + RETRY_MAXNODES + '...');
    }
    var retryOpts = Object.assign({}, opts, { maxNodes: RETRY_MAXNODES });
    var res2 = runSearch(e, retryOpts);

    var totalElapsed = (res.elapsed + res2.elapsed).toFixed(3) + 's';
    res2.audit = '    d: ' + res2.depth + ', p: ' + res2.positions + ', e: ' + totalElapsed + ' (retry 10k)';
    res2.elapsed = res.elapsed + res2.elapsed;
    res2.retried = true;
    return res2;
  }

  return res;
}
*/

function solve (e, opts) {
  opts = opts || {};
  var res = runSearch(e, opts);

  // Retry with 10k nodes when running at default beam width (2000),
  // Pass 1 failed, and it progressed past shallow dead-ends (depth > 10)
  if (MAXNODES === DEFAULT_MAXNODES && res.result.length === 0 && res.depth > RETRY_MIN_DEPTH) {
    if (!opts.quiet) {
      console.log('Pass 1 (' + DEFAULT_MAXNODES + ' nodes) failed at depth=' + res.depth + ' — retrying with maxNodes=' + RETRY_MAXNODES + '...');
    }
    var retryOpts = Object.assign({}, opts, { maxNodes: RETRY_MAXNODES });
    var res2 = runSearch(e, retryOpts);

    var totalElapsed = (res.elapsed + res2.elapsed).toFixed(3) + 's';
    res2.audit = '    d: ' + res2.depth + ', p: ' + res2.positions + ', e: ' + totalElapsed + ' (retry 10k)';
    res2.elapsed = res.elapsed + res2.elapsed;
    res2.retried = true;
    return res2;
  }

  return res;
}

function runSearch (e, opts) {
  opts = opts || {};
  MAXDEPTH = opts.maxDepth || DEFAULT_MAXDEPTH;
  MAXNODES = opts.maxNodes || DEFAULT_MAXNODES;
  activeHeuristic = opts.heuristic === 'old' ? heuristicOld
                  : opts.heuristic === 'new' ? heuristicNew
                  : typeof opts.heuristic === 'function' ? opts.heuristic
                  : heuristicTuned;
  var quiet = !!opts.quiet;

  // init global at each entry to solve
  position = new Map();
  size  = 0;
  depth = 0;
  found = 0;
  result_scores = {
    result: [],
    scores: []
  };

  var tableau  = [],
      stack    = [],
      stacklen = 0,
      init = () => { // init global before each search
        nextstack = [];
        staged    = new Set();
        loscore   = MAXSCORE;
        midscore  = MAXSCORE;
        hiscore   = 0;
        cnt       = 0;
      },
      start = new Date().getTime(),
      f = (d, n) => ('        ' + n + ' ').slice(-d),
      out = () => {
        var now = new Date(),
            ts = now.toTimeString().slice(0, 8),
            sec = ((now.getTime() - start) / 1000).toFixed(1);
        return [
          ts, ' (', f(6, sec + 's'), ')',
          ' depth=', f(4, depth),
          ' score=', f(4, loscore),
                     f(4, midscore),
                     f(4, hiscore),
          ' stk=', f(7, stacklen),
          ' p=',   f(8, size),
          ' cnt=', f(8, cnt)
        ].join('');
      };

  init();
  if (e.length) {
    tableau = e;
    if (!quiet) console.log( message(tableau, '\n') );
    var entre         = new Entry(tableau);
    entre.value.score = activeHeuristic(tableau);
    nextstack.push(entre);
  }

  while (depth < MAXDEPTH && nextstack.length > 0 && !found) {
    nextstack.sort(function (a, b) {
      if (a.value.score !== b.value.score) {
        return a.value.score - b.value.score;
      }
      return a.value.tie - b.value.tie;
    });
    var stack = nextstack.slice(0, MAXNODES);
    for (var k = 0; k < stack.length; k++) {
      position.set(stack[k].key, stack[k].value);
      size++;
    }
    stacklen = stack.length;
    depth++;
    init();

    for (var i = 0; i < stack.length; i++) {
      tableau = fromToken(stack[i]);
      search(tableau);
      if (found) break;
    }
    if (nextstack.length > 0) {
      var sortedScores = nextstack.map(function (item) { return item.value.score; }).sort(function (a, b) { return a - b; });
      midscore = sortedScores[Math.min(MAXNODES - 1, sortedScores.length - 1)];
    }
    if (!quiet) console.log(out());
  }
  position = nextstack = staged = null; // free memory

  if (!quiet) {
    console.log(result_scores.scores.map(function (s, i) {
        return i + ':' + s;
      }).join(' ')
    );
  }
  var elapsedNum = (new Date().getTime() - start) / 1000;
  var elapsed = elapsedNum + 's';
  if (!quiet) console.log(elapsed);

  return {
    audit: '    d: ' + depth + ', p: ' + size + ', e: ' + elapsed,
    result: result_scores.result,
    depth: depth,
    elapsed: elapsedNum,
    positions: size
  };
}

function search (tableau) {
  var nodelist = gen(tableau);
  for (var i = 0; i < nodelist.length; i++) {
    autoplay(tableau, nodelist[i]);

    var score = activeHeuristic(tableau);
    if (score < loscore) loscore = score;
    if (score > hiscore) hiscore = score;

    var entry = new Entry(tableau);
    if (!position.has(entry.key) && !staged.has(entry.key)) {
      entry.value.score = score;
      entry.value.tie   = remainingTableauCards(tableau);
      entry.value.depth = depth;
      entry.value.node  = nodelist[i];

      nextstack.push(entry);
      staged.add(entry.key);

      if (isKings(tableau)) {
        result_scores = backtrack(position, entry);
        found = true;
      }
    }

    cnt++;
    if (found) break;
    undo(tableau, nodelist[i]);
  }
}

function remainingTableauCards (tableau) {
  var home = 0;
  for (var c = HOMEOFFSET; c < MAXCOLS; c++) {
    home += rank(tableau[c][0]);
  }
  return 52 - home;
}

/*
//

./module-entry.js
var quickSort = require('./module-sort');
*/
function Entry (tableau){ // Class

  this.value = {
    token: [],
    depth: 0,
    score: 0,
    tie: 0,
    node: []
  };
  var foundation = [], cascades = [];
  for (var c = 0; c < MAXCOLS; c++){
    var i = tableau[c][0];
    if (i) foundation.push([String.fromCharCode(i), c]);

    for (var r = 1, str = ""; r < MAXROWS; r++){
      var j = tableau[c][r];
      if (j) str += String.fromCharCode(j);
    }
    if (str) cascades.push([str, c]);
  }

  var f = quickSort(foundation)
    .map(function (p){
      this.value.token.push(p[1]);
      return p[0];
    }, this)
    .join("");

  var k = quickSort(cascades)
    .map(function (p){
      this.value.token.push(p[1]);
      return p[0];
    }, this);

  this.key = [f].concat(k).join(" ");
}

/*
module.exports = Entry;
//

./module-fromToken.js
*/
function fromToken (entry){
  var tableau = Array(8), c, r;
  for (c = 0; c < MAXCOLS; c++)
    tableau[c] = zeroArray(MAXROWS);

  var cascades = entry.key.split(" "); // cascades[0] is foundation
  for (c = 0; c < cascades[0].length; c++)
    tableau[entry.value.token[c]][0] = cascades[0].charCodeAt(c);

  var offset = cascades[0].length - 1;
  for (c = 1; c < cascades.length; c++)
    for (r = 0; r < cascades[c].length; r++)
      tableau[entry.value.token[c + offset]][r + 1] = cascades[c].charCodeAt(r);

  return tableau;
}

/*
module.exports = fromToken;
//

./module-heuristic.js
*/
function heuristicOld (tableau) {
  var score = 64,
    z = zeroArray(MAXCOLS), ecount = 0, fcount = 0;

  for (var c = 0; c < MAXCOLS; c++) {
    if (rank(tableau[c][1]) === 0) ecount++;
    for (var r = 1; r < 19 && rank(tableau[c][r]) !== 0; r++) z[c] = r;
  }
  for (var c = 0; c < MAXFREE; c++) {
    if (rank(tableau[c][0]) === 0) fcount++;
  }

  for (var c = HOMEOFFSET; c < MAXCOLS; c++)
    score -= rank(tableau[c][0]);

  score -= ecount;
  score -= fcount;
  for (var c = 0; c < MAXCOLS; c++) {
    if (z[c] > 1) {
      for (var r = 1; r < z[c]; r++) {
        var src = tableau[c][r + 1];
        var dst = tableau[c][r];
        score += inSequence(src, dst) ? 0 : 1;
        score += rank(src) > rank(dst) ? 1 : 0;
      }
    }
  }
  return score;
}

function heuristicNew (tableau) {
  var score = 64,
    z = zeroArray(MAXCOLS), ecount = 0, fcount = 0,
    need = [0, 0, 0, 0], minHome = 13, maxHome = 0;

  for (var c = 0; c < MAXCOLS; c++) {
    if (rank(tableau[c][1]) === 0) ecount++;
    for (var r = 1; r < 19 && rank(tableau[c][r]) !== 0; r++) z[c] = r;
  }
  for (var c = 0; c < MAXFREE; c++) {
    if (rank(tableau[c][0]) === 0) fcount++;
  }

  for (var c = HOMEOFFSET; c < MAXCOLS; c++) {
    var hr = rank(tableau[c][0]);
    score -= hr;
    need[c - HOMEOFFSET] = hr + 1;
    if (hr < minHome) minHome = hr;
    if (hr > maxHome) maxHome = hr;
  }

  score -= ecount;
  score -= fcount;

  var mobility = ecount + fcount;
  if (mobility === 0) score += 6;
  else if (mobility === 1) score += 3;

  if (maxHome - minHome > 2) score += (maxHome - minHome - 2);

  for (var c = 0; c < MAXCOLS; c++) {
    for (var r = 1; r <= z[c]; r++) {
      var card = tableau[c][r];
      var cr = rank(card), cs = suit(card);

      var cardsAbove = z[c] - r;
      if (cardsAbove > 0) {
        if (cr === need[cs]) score += cardsAbove * 2;
        else if (cr === need[cs] + 1) score += cardsAbove;
      }

      if (r < z[c]) {
        var below = tableau[c][r + 1];
        score += inSequence(below, card) ? 0 : 1;
        score += rank(below) > cr ? 1 : 0;
        if (suit(below) === cs && cr < rank(below)) score += 1;
      }
    }
  }
  return score;
}

function heuristicTuned (tableau) {
  var score = 64,
    z = zeroArray(MAXCOLS), ecount = 0, fcount = 0,
    need = [0, 0, 0, 0], minHome = 13, maxHome = 0;

  for (var c = 0; c < MAXCOLS; c++) {
    if (rank(tableau[c][1]) === 0) ecount++;
    for (var r = 1; r < 19 && rank(tableau[c][r]) !== 0; r++) z[c] = r;
  }
  for (var c = 0; c < MAXFREE; c++) {
    if (rank(tableau[c][0]) === 0) fcount++;
  }

  for (var c = HOMEOFFSET; c < MAXCOLS; c++) {
    var hr = rank(tableau[c][0]);
    score -= hr;
    need[c - HOMEOFFSET] = hr + 1;
    if (hr < minHome) minHome = hr;
    if (hr > maxHome) maxHome = hr;
  }

  score -= ecount;
  score -= fcount;

  // 1. Zero-mobility bottleneck penalty
  var mobility = ecount + fcount;
  if (mobility === 0) score += 5;
  else if (mobility === 1) score += 2;

  // 2. Foundation lag penalty (helps autoplay trigger earlier)
  if (maxHome - minHome > 2) score += (maxHome - minHome - 2);

  for (var c = 0; c < MAXCOLS; c++) {
    for (var r = 1; r <= z[c]; r++) {
      var card = tableau[c][r];
      var cr = rank(card), cs = suit(card);

      // 3. Softened buried next-home card penalty (1.5x for need, 0.5x for need+1)
      var cardsAbove = z[c] - r;
      if (cardsAbove > 0) {
        if (cr === need[cs]) score += Math.ceil(cardsAbove * 1.5);
        else if (cr === need[cs] + 1) score += Math.floor(cardsAbove * 0.5);
      }

      if (r < z[c]) {
        var below = tableau[c][r + 1];
        score += inSequence(below, card) ? 0 : 1;
        score += rank(below) > cr ? 1 : 0;

        // 4. Same-suit inversion (low card trapped above high card of same suit)
        if (suit(below) === cs && cr < rank(below)) score += 1;
      }
    }
  }
  return score;
}

/*
module.exports = heuristic;
//

./module-backtrack.js
*/
function backtrack (position, entry){
  var result = [],
      scores = [];
  while (true) {
    scores.push(entry.value.score);
    if (entry.value.depth === 0)
      break;
    result.push(entry.value.node);

    var tableau = fromToken(entry);
    undo(tableau, entry.value.node);
    entry = new Entry(tableau);
    entry.value = position.get(entry.key);
  }
  return {
    result: result.reverse(),
    scores: scores.reverse()
  };
}
/*
module.exports = backtrack;
//

./module-sort.js
*/
var quickSort = (function () {

    function partition(array, left, right) {
        var cmp = array[right - 1][0],
            minEnd = left,
            maxEnd;
        for (maxEnd = left; maxEnd < right - 1; maxEnd += 1) {
            if (array[maxEnd][0] <= cmp) {
                swap(array, maxEnd, minEnd);
                minEnd += 1;
            }
        }
        swap(array, minEnd, right - 1);
        return minEnd;
    }

    function swap(array, i, j) {
        var temp = array[i];
        array[i] = array[j];
        array[j] = temp;
        return array;
    }

    function quickSort(array, left, right) {
        if (left < right) {
            var p = partition(array, left, right);
            quickSort(array, left, p);
            quickSort(array, p + 1, right);
        }
        return array;
    }

    return function (array) {
        return quickSort(array, 0, array.length);
    };
})();
/*
module.exports = quickSort;
//

./module-gen.js
*/
function gen (tableau){
  var nodelist = [], node, src, c, r, j, k, x, y,
    z = [], ecount = 0, fcount = 0, eindex = -1, findex = -1;

  for(c=0;8>c;c++){
    0 === rank(tableau[c][1])&&(ecount++,eindex<0&&(eindex=c)),z[c]=0;
    for(r=1;19>r&&0 !== rank(tableau[c][r]);r++) z[c]=r;
  }
  for(c=0;4>c;c++)
    0 === rank(tableau[c][0])&&(fcount++,findex<0&&(findex=c));

  for(c=0;4>c;c++){
    src=tableau[c][0];
    if(rank(src) !== 0){
      rank(src)-1==rank(tableau[suit(src)+HOMEOFFSET][0])&&
        nodelist.push([[c,0,suit(src)+HOMEOFFSET,0,"fh"]]);

      ecount>0&&nodelist.push([[c,0,eindex,1,"fe"]]);

      for(j=0;8>j;j++)
        if(z[j] !== 0){
          node=[c,0,j,z[j]+1,"fc"];
          nodeSequence(tableau, node)&&nodelist.push([node]);
  } }   }

  for (c=0;c<8;c++){
    if (z[c] === 0) continue;
    src = tableau[c][z[c]];
    rank(src)-1==rank(tableau[suit(src)+HOMEOFFSET][0])&&
      nodelist.push([[c,z[c],suit(src)+HOMEOFFSET,0,"ch"]]);

    fcount>0&&nodelist.push([[c,z[c],findex,0,"cf"]]);

    if (ecount>0){
      for (k=z[c]; k>1; k--){
        if(!(z[c] == k || nodeSequence(tableau, [c, k+1, c, k+1])))
          break;

        if(ecount*(fcount+1)>z[c]-k){
          for(node=[],x=k,y=1;x<=z[c];)
            node.push([c,x++,eindex,y++,"ce"]);
          nodelist.push(node);
    } } }

    for (j=0; j<8; j++){
      if (z[j] === 0 || j==c) continue;
      for (k=z[c]; k>0; k--){
        if(!(z[c] == k || nodeSequence(tableau, [c, k+1, c, k+1])))
          break;
        if ((ecount+1)*(fcount+1)>z[c]-k &&
            nodeSequence(tableau, [c, k, j, z[j]+1]) ){
          for (node=[],x=k,y=z[j]+1;x<=z[c];)
            node.push([c,x++,j,y++,'cc']);
          nodelist.push(node);
  } } } }
  return nodelist;
}

function nodeSequence (tableau, node){
  var src = tableau[node[0]][node[1]],
      dst = tableau[node[2]][node[3] - 1];
  return inSequence(src, dst);
}

/*
module.exports = gen;
//

./module-autoplay.js
*/
function autoplay (tableau, node){
  node.forEach(function (move) {
    play(this, move);
  }, tableau);

  var safe = true, c, r, src, move;
  while (safe) {
    safe = false;
    for (c = 0; c < MAXFREE; c++){
      src = tableau[c][0];
      if (!rank(src)) continue;
      if (rank(src) === rank(tableau[suit(src) + HOMEOFFSET][0]) + 1 &&
         (rank(src) < 3 || adjacentHomecells(tableau, src))){
        move = [c, 0, suit(src) + HOMEOFFSET, 0, 'afh'];
        node.push(move);
        play(tableau, move);
        safe = true;
    } }

    for (c = 0; c < MAXCOLS; c++){
      r = 0;
      while(rank(tableau[c][r + 1])) r++;
      if (!r) continue;
      src = tableau[c][r];
      if (rank(src) === rank(tableau[suit(src) + HOMEOFFSET][0]) + 1 &&
         (rank(src) < 3 || adjacentHomecells(tableau, src))){
        move = [c, r, suit(src) + HOMEOFFSET, 0, 'ach'];
        node.push(move);
        play(tableau, move);
        safe = true;
    } }
  }
  return node;
}

function adjacentHomecells (tableau, src) {
  return ((src & 16) === 0 &&
     rank(src) <= rank(tableau[5][0]) + 1 &&
     rank(src) <= rank(tableau[7][0]) + 1
  ||
     (src & 16)  !== 0 &&
     rank(src) <= rank(tableau[4][0]) + 1 &&
     rank(src) <= rank(tableau[6][0]) + 1);
};

/*
module.exports = autoplay;
//

./module-util.js
*/
function play(tableau, move) {
  tableau[move[DSTCOL]][move[DSTROW]] = tableau[move[SRCCOL]][move[SRCROW]];
  tableau[move[SRCCOL]][move[SRCROW]] = 0;
}

function undo(tableau, node) {
  for (var i = node.length - 1; i >= 0; i--) {
    var move = node[i];
    tableau[move[SRCCOL]][move[SRCROW]] = tableau[move[DSTCOL]][move[DSTROW]];

    if (move[DSTROW] == 0 &&
      move[DSTCOL] >= HOMEOFFSET &&
      rank(tableau[move[DSTCOL]][move[DSTROW]]) > 1) {
      tableau[move[DSTCOL]][move[DSTROW]]--;
    } else {
      tableau[move[DSTCOL]][move[DSTROW]] = 0;
} } }

function message (tableau, sep, ascii){
  for (var msg = '\n' === sep ? sep : '', flag = true, r = 0, n, card; flag;){
    r > 0 && (flag = false);
    for (var c = 0; c < MAXCOLS; c++){
      n = tableau[c][r];
      card = ascii ? String.fromCharCode(n||32) : asString(n);
      n && (flag = true);
      msg += card + " ";
    }
    msg += sep, r++;
  }
  return msg;
}

function Card(src) {
  if (arguments.length == 2) {
    this.rank = arguments[0];
    this.suit = arguments[1];
  } else {
    var pos = src.css("backgroundPosition").match(/\d+/g);
    this.rank = pos[0] / 5 + 1;
    this.suit = pos[1] / 20;
} }
Card.prototype.toString = function () {return " A23456789TJQK" [this.rank] + "DCHS " [this.suit];};

var zeroArray = (len) => Array.apply(null, Array(len)).map(Number.prototype.valueOf, 0),

  isKings = (tableau) => {
    for (var f = true, c = HOMEOFFSET; c < MAXCOLS; c++) {
      if (rank(tableau[c][0]) !== KING) {
        f = false;
        break;
    } }
    return f;
  },

  inSequence = (src, dst) => rank(src) + 1 == rank(dst) && (src & 16) !== (dst & 16),
  asString = (n) => n ? ' A23456789TJQK' [rank(n)] + 'DCHS ' [suit(n)] : '  ',
  rank = (r) => r      & 15,
  suit = (s) => s >> 4 &  3;

module.exports = solve;
