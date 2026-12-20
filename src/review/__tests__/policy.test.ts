import { nextReviewState, MIN_SESSION_MS, COOLDOWN_MS } from '../policy';

const PLAY = MIN_SESSION_MS;
const s0 = { sessions: 0, lastAsked: null };

test('short sessions do not count', () => {
  const r = nextReviewState(s0, PLAY - 1, 0);
  expect(r).toEqual({ state: s0, ask: false });
});

test('a reveal counts even when the session was short', () => {
  expect(nextReviewState(s0, 5_000, 0, true).state.sessions).toBe(1);
});

test('never asks after a session without a reveal', () => {
  let s = s0;
  for (let i = 0; i < 4; i++) {
    const r = nextReviewState(s, PLAY, 1000, false);
    expect(r.ask).toBe(false);
    s = r.state;
  }
  expect(nextReviewState(s, PLAY, 1000, true).ask).toBe(true);
});

test('asks on 2nd played session with a reveal, then waits out the cooldown', () => {
  let s = s0;
  const asks: boolean[] = [];
  for (let i = 0; i < 3; i++) {
    const r = nextReviewState(s, PLAY, 1000, true);
    s = r.state;
    asks.push(r.ask);
  }
  expect(asks).toEqual([false, true, false]);
  expect(nextReviewState(s, PLAY, 1000 + COOLDOWN_MS - 1, true).ask).toBe(false);
  expect(nextReviewState(s, PLAY, 1000 + COOLDOWN_MS, true).ask).toBe(true);
});
