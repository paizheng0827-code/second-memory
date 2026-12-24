// One slot per personal word. The daily rating ledger survives every replay and mode switch.
const ExamCore = (() => {
  const modes = ['match', 'repair', 'boss'];
  function stages(mode, count, hatched=true) {
    if (!hatched && mode==='boss') return [];
    if (!hatched && mode==='mixed') {
      return [{mode:'match',count:Math.ceil(count/2)},{mode:'repair',count:Math.floor(count/2)}].filter(s=>s.count);
    }
    if (mode !== 'mixed') return [{ mode, count }];
    const n = Math.floor(count / 3);
    const sizes = [n, n + (count % 3 === 2 ? 1 : 0), Math.ceil(count / 3)];
    return modes.map((mode, i) => ({ mode, count: sizes[i] })).filter(s => s.count);
  }

  function start(mode, ids, practice = false, hatched=true) {
    if (mode==='boss' && !hatched) return null;
    const items = [];
    for (const stage of stages(mode, ids.length,hatched)) {
      for (let j = 0; j < stage.count; j++) {
        items.push({ id: ids[items.length], mode: stage.mode, attempts: 0, done: false });
      }
    }
    return { mode, items, practice, solved: 0, combo: 0, peak: 0, delta: 0, points: 0, ms: 0,
      enemy: Math.floor(Math.random() * 3), board: null };
  }

  function answer(day, index, right, rate) {
    const run = day.run, item = run.items[index];
    if (!item || item.done) return;
    const first = !item.attempts++;
    if (first) {
      item.correct = right;
      if (!run.practice && !day.rated.includes(item.id)) {
        day.rated.push(item.id);
        const rating = rate(item.id, right);
        if (rating) run.delta += rating.after - rating.before;
      }
    }
    run.combo = first && right ? run.combo + 1 : 0;
    run.peak = Math.max(run.peak, run.combo);
    const burst = run.combo > 0 && run.combo % 3 === 0;
    if (right) {
      item.done = true;
      run.solved++;
      run.points += first ? (burst ? 150 : 100) : 30;
    }
    return { first, burst };
  }

  function report(run) {
    const missed = run.items.filter(item => item.correct === false).sort((a,b) => b.attempts - a.attempts);
    const hits = run.items.length - missed.length;
    const accuracy = 100 * hits / run.items.length;
    const grade = accuracy === 100 ? 'SSS' : accuracy >= 95 ? 'SS' : accuracy >= 90 ? 'S'
      : accuracy >= 80 ? 'A' : accuracy >= 60 ? 'B' : 'C';
    return { hits, grade, missed, accuracy: Math.round(accuracy * 10) / 10 };
  }

  function finish(day) {
    const run = day.run;
    if (run.solved !== run.items.length || run.practice) return;
    const prior = day.best[run.mode];
    const { hits, grade } = report(run);
    run.record = !prior || hits > prior.hits || (hits === prior.hits && run.ms < prior.ms);
    if (run.record) day.best[run.mode] = { grade, hits, ms: run.ms };
  }

  function matchBatch(items, compatible) {
    const batch = [];
    for (let i = 0; i < items.length && batch.length < 5; i++) {
      if (!items[i].done && items[i].mode === 'match' && batch.every(j => compatible(i, j))) batch.push(i);
    }
    return batch;
  }

  function puzzle(word, stars, shuffle) {
    const letters = Array.from(word);
    const valid = letters.map((ch, i) => /[a-z]/i.test(ch) ? i : -1).filter(i => i >= 0);
    const count = Math.min(valid.length, 8, Math.ceil(valid.length / 6) + stars, Math.max(1, valid.length - 1));
    const gaps = shuffle(valid).slice(0, count).sort((a,b) => a - b);
    const solution = gaps.map(i => letters[i].toLowerCase());
    const extras = shuffle([...'abcdefghijklmnopqrstuvwxyz'].filter(ch => !solution.includes(ch))).slice(0, 3);
    return { letters, gaps, keys: shuffle([...solution, ...extras]), input: [] };
  }
  function restored(board) {
    return board.gaps.every((gap, i) => board.letters[gap].toLowerCase() === board.keys[board.input[i]]);
  }
  return { modes, stages, start, answer, report, finish, matchBatch, puzzle, restored };
})();
if (typeof module !== 'undefined') module.exports = ExamCore;
