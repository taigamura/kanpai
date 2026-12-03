import { computeNumberLineOutcome } from '../numberLineScore';

describe('意思疎通 outcome', () => {
  const roster = ['A', 'B', 'C'];

  it('flags a perfect order with no loser', () => {
    const numbers = { A: 10, B: 50, C: 90 };
    const out = computeNumberLineOutcome(roster, numbers, ['A', 'B', 'C']);
    expect(out.perfect).toBe(true);
    expect(out.loser).toBeNull();
    expect(out.actual).toEqual(['A', 'B', 'C']);
  });

  it('names the most-misplaced player as the loser', () => {
    // True order A(10) < B(50) < C(90). Group guessed C, B, A (fully reversed).
    const numbers = { A: 10, B: 50, C: 90 };
    const out = computeNumberLineOutcome(roster, numbers, ['C', 'B', 'A']);
    expect(out.perfect).toBe(false);
    // A and C both have error 2; B has error 0. Tie breaks toward the larger number → C.
    expect(out.loser).toBe('C');
  });

  it('makes a true tie a joint loss', () => {
    // True order A(5) < B(40) < C(60). Guess B, A, C → A and B both off by 1 and by 35.
    const numbers = { A: 5, B: 40, C: 60 };
    const out = computeNumberLineOutcome(roster, numbers, ['B', 'A', 'C']);
    expect(out.losers).toEqual(['B', 'A']);
  });

  it('names the single worst when positional errors differ', () => {
    const numbers = { A: 10, B: 50, C: 60 };
    // Guess B, C, A: A err 2 (10 vs slot 60 → 50), B err 1, C err 1 → A alone.
    const out = computeNumberLineOutcome(roster, numbers, ['B', 'C', 'A']);
    expect(out.losers).toEqual(['A']);
    // Guess C, A, B: C err 2 (60 vs slot 10 → 50), A err 1, B err 1 → C alone.
    expect(computeNumberLineOutcome(roster, numbers, ['C', 'A', 'B']).losers).toEqual(['C']);
  });

  it('uses distance when positional errors tie', () => {
    // 4 players. True P(1) < Q(2) < R(50) < S(99). Guess Q, P, S, R:
    // all off by 1; P/Q dist 1, R/S dist 49 → R and S lose.
    const r4 = ['P', 'Q', 'R', 'S'];
    const out = computeNumberLineOutcome(r4, { P: 1, Q: 2, R: 50, S: 99 }, ['Q', 'P', 'S', 'R']);
    expect(out.losers).toEqual(['S', 'R']);
  });

  it('handles an empty order defensively', () => {
    const out = computeNumberLineOutcome(roster, { A: 1, B: 2, C: 3 }, []);
    expect(out.perfect).toBe(false);
    expect(out.loser).toBeNull();
  });
});
