// v1 game registry. All offline, single-phone, pass-around. Home-list ORDER is deliberate
// (2026-10-02 4.3(b) reframe): the original conversation games lead, the classics follow.
import type { IconName } from '@/components/Icon';
import { copy } from '@/content/copy';

// Game TITLES are single-sourced from content/copy.json (copy.<id>.title) so the home tiles,
// the roster screen, and each game's own header can never drift apart — edit the title once.
// subtitle/rules stay here (home-tile content, kept in the data layer by design).

export type GameId =
  | 'yamanote'
  | 'roulette'
  | 'highlow'
  | 'chinchiro'
  | 'kingscup'
  | 'anketo'
  | 'katakana'
  | 'numberline';

export type GameDef = {
  id: GameId;
  title: string;
  subtitle: string;
  icon: IconName;
  needsRoster: boolean; // true => require player names before playing
  minPlayers: number;
  status: 'playable' | 'stub'; // scaffold marker; flip to 'playable' as each is built
  rules: string[]; // shown by the ルール button on the home tile (no need to open the game)
};

export const GAMES: GameDef[] = [
  {
    id: 'numberline',
    title: copy.numberline.title,
    subtitle: '数字を言葉にして、小さい順に並ぶ',
    icon: 'game-numberline',
    needsRoster: true,
    minPlayers: 2,
    status: 'playable',
    rules: [
      '各自こっそり1〜100の数字が配られます。お題に沿って、その数字の大きさを表す言葉で表現。',
      '全員で相談して小さい順に並べ、答え合わせ。',
      '本当の順番から一番ズレていた人が罰ゲーム。ぴったり並べば全員成功。',
    ],
  },
  {
    id: 'katakana',
    title: copy.katakana.title,
    subtitle: 'カタカナ語をカタカナ・英語ぬきで説明',
    icon: 'game-katakana',
    needsRoster: true,
    minPlayers: 2,
    status: 'playable',
    rules: [
      '出題者だけがカタカナのお題を見て、カタカナ語と英語を使わず日本語だけで説明します。',
      '制限時間内に誰かが当てたら、出題者と当てた人の両方に得点（2人のときは出題者だけ）。',
      '目標点に最初に到達した人の勝ち。最下位の人が罰ゲーム。',
    ],
  },
  {
    id: 'anketo',
    title: copy.anketo.title,
    subtitle: '「誰が一番◯◯？」をこっそり投票',
    icon: 'game-anketo',
    needsRoster: true,
    minPlayers: 3,
    status: 'playable',
    rules: [
      'お題にスマホを回して、1人ずつこっそり投票します。',
      '全員の投票が終わると集計を発表。',
      '最多得票の人が罰ゲーム。',
    ],
  },
  {
    id: 'yamanote',
    title: copy.yamanote.title,
    subtitle: 'お題に沿って順番に答える定番',
    icon: 'game-yamanote',
    needsRoster: false,
    minPlayers: 2,
    status: 'playable',
    rules: [
      'お題を1つ引き、テンポよく順番に答えていきます。',
      '詰まる・被る・リズムを外したら負け。',
      '負けた人は罰ゲーム。',
    ],
  },
  {
    id: 'kingscup',
    title: copy.kingscup.title,
    subtitle: 'カードごとにルールが発動',
    icon: 'game-kingscup',
    needsRoster: false,
    minPlayers: 2,
    status: 'playable',
    rules: [
      '山札から1枚引き、出た数字のルールに従います。',
      'K（キング）を引いた人は「キングの罰」を1つ考えて発表します。',
      '4枚目のKを引いた人が、たまったキングの罰を全部やります。',
    ],
  },
  {
    id: 'highlow',
    title: copy.highlow.title,
    subtitle: '次のカードは上か下か',
    icon: 'game-highlow',
    needsRoster: false,
    minPlayers: 1,
    status: 'playable',
    rules: [
      'スマホを真ん中に置いて、順番に次のカードが上（ハイ）か下（ロー）かを予想。',
      '当たれば次の人へ、外れたら負け。',
      '負けた人は罰ゲーム。',
    ],
  },
  {
    id: 'roulette',
    title: copy.roulette.title,
    subtitle: 'スマホを回して…爆発するのは誰だ',
    icon: 'game-roulette',
    needsRoster: false,
    minPlayers: 2,
    status: 'playable',
    rules: [
      'スタートしたらスマホを隣へ回していきます。',
      'ランダムな数秒後に爆発。そのとき持っていた人が負け。',
      '負けた人は罰ゲーム。',
    ],
  },
  {
    id: 'chinchiro',
    title: copy.chinchiro.title,
    subtitle: 'サイコロ3つで勝負',
    icon: 'game-chinchiro',
    needsRoster: false,
    minPlayers: 1,
    status: 'playable',
    rules: [
      '順番に3つのサイコロを振り、出た役で勝負します。',
      'シゴロ（4-5-6）やゾロ目は強い役、ヒフミ（1-2-3）や目なしは弱い役。',
      '一番弱い役の人が罰ゲーム。',
    ],
  },
];
