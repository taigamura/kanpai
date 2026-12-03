// Pure scoring for 意思疎通ゲーム. Kept out of the component so it can be unit-tested.
//
// Given each player's secret number and the order the group guessed (small→large), the loser is
// the player whose guessed position is furthest from their true position (largest positional
// error). Ties on that error break on how far the player's number is from the number that truly
// belongs in the slot they were placed in (2026-12-03; was "larger number loses", which punished
// whoever happened to be dealt a big number). Still tied = joint losers, like every other game.
// A round where every position is already correct is `perfect` and has no loser (全員成功).

export type NumberLineRow = {
  name: string;
  number: number;
  guessPos: number; // 0-indexed position in the group's guessed order
  err: number; // |guessPos - actualPos|
  dist: number; // |number - number truly at guessPos|
  actualPos: number;
};

export type NumberLineOutcome = {
  actual: string[]; // names sorted ascending by number (the true order)
  rows: NumberLineRow[]; // one per guessed name, in guessed order
  perfect: boolean;
  loser: string | null; // first of `losers` (kept for callers that want one name)
  losers: string[];
};

export function computeNumberLineOutcome(
  roster: string[],
  numbers: Record<string, number>,
  ordered: string[],
): NumberLineOutcome {
  const actual = [...roster].sort((a, b) => (numbers[a] ?? 0) - (numbers[b] ?? 0));
  const rows: NumberLineRow[] = ordered.map((name, guessPos) => {
    const actualPos = actual.indexOf(name);
    const number = numbers[name] ?? 0;
    const slot = numbers[actual[guessPos]] ?? number;
    return { name, number, guessPos, actualPos, err: Math.abs(guessPos - actualPos), dist: Math.abs(number - slot) };
  });
  const perfect = rows.length > 0 && rows.every((r) => r.err === 0);
  let losers: string[] = [];
  if (!perfect && rows.length > 0) {
    const maxErr = Math.max(...rows.map((r) => r.err));
    const worst = rows.filter((r) => r.err === maxErr);
    const maxDist = Math.max(...worst.map((r) => r.dist));
    losers = worst.filter((r) => r.dist === maxDist).map((r) => r.name);
  }
  return { actual, rows, perfect, loser: losers[0] ?? null, losers };
}
