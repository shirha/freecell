@rem heuristic tuned
@rem solver2 defaults to --maxnodes 2000 --maxdepth 65 and
@rem will auto-retry at --maxnodes 10000 on failed solves
@rem setting maxnodes != 2000 will cancel auto-retry

node js\bench.js --compare --suite --maxnodes 2001

node js\bench.js 57148 72210

node --max-old-space-size=8192 js\bench.js --maxdepth 100 --maxnodes 250000 94717719
