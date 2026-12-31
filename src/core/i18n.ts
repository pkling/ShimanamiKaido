/** Every word the game shows, in English and Japanese. `ja` has the type of `en`, so a missing line does not compile. */
import type { BikeId } from './bikes';
import type { Direction, Weather } from './save';
export type Lang = 'en' | 'ja';
export const LANGS: [Lang, string][] = [['en', 'English'], ['ja', '日本語']];
const en = {
  lang: 'en' as Lang, title: 'Shimanami Kaidō', language: 'Language',
  town: { south: 'Imabari', north: 'Onomichi' } as Record<Direction, string>,
  load: { islands: 'Laying out the islands', hills: 'Raising the hills', quality: 'Changing picture quality' },
  hud: { relax: 'Relax', view: 'View', bell: 'Bell', photo: 'Photo', menu: 'Menu', pedal: 'Pedal', brake: 'Brake', openMap: 'Open the map', kmh: 'km/h', mph: 'mph', to: (d: string, t: string) => `${d} to ${t}`, next: (p: string, d: string) => `${p} in ${d}`, seek: 'Place along the ride', at: (p: string, d: string) => `${p}, ${d}` },
  home: {
    lead: (km: number) => `Shimanami Kaidō: ${km} kilometres by bicycle across the Seto Inland Sea, at true scale.`, go: 'Continue the ride', goNote: (at: string, d: string, dir: Direction, bike: string) => `${at}, ${d} in, to ${dir === 'south' ? 'Imabari' : 'Onomichi'} by ${bike.toLowerCase()}`, choose: 'Choose a bike', bikes: 'Change bike or new ride', map: 'Map',
    fresh: 'New ride', stamps: 'Stamp book', settings: 'Settings', about: 'About the map', soundOn: 'Sound on', soundOff: 'Sound off', soundStart: 'Play music',
  },
  garage: { bicycle: 'Bicycle', back: 'Back', plan: 'Plan the ride', rideOn: 'Ride on' },
  plan: {
    title: 'Plan the ride', direction: 'Direction', dirs: { south: 'Onomichi → Imabari', north: 'Imabari → Onomichi' } as Record<Direction, string>, from: 'Start from', first: { south: 'The very beginning: Mukaishima ferry pier', north: 'The very beginning: Imabari Station' } as Record<Direction, string>, onward: (at: string) => `Where you left off: ${at}`, option: (e: string, j: string) => `${e}, ${j}`,
    note: (d: string, t: string) => `${d} to ride, around ${t} at an easy pace.`, replaces: (at: string) => ` This replaces your saved ride in this direction, which is on ${at}.`, setOff: (t: string) => `Set off at ${t}`, weather: 'Weather', wx: { clear: 'Clear', haze: 'Spring haze', cloudy: 'Broken cloud' } as Record<Weather, string>, start: 'Start riding',
    heading: { south: 'Riding south, from Honshū to Shikoku', north: 'Riding north, from Shikoku to Honshū' } as Record<Direction, string>, startPin: (p: string) => `Start: ${p}`, finishPin: (p: string) => `Finish: ${p}`, ends: { south: 'Mukaishima pier', north: 'Imabari Station' } as Record<Direction, string>,
    path: 'Cycle path and bridges', road: 'Road shared with light traffic',
    map: (a: string, b: string) => `Map of the route. You ride from ${a} to ${b}.`,
  },
  pause: { rest: (d: string, t: string) => `Taking a rest. ${d} ridden in ${t} so far. `, saved: 'Your place is saved in this browser.', blocked: 'This browser is blocking storage, so your place can’t be saved.', keep: 'Keep riding', here: 'You' },
  stamps: { some: (n: number, of: number) => `Stamp book: ${n} of ${of}`, none: 'Stamp book: ride past a place to collect its stamp', close: 'Close' },
  settings: {
    title: 'Settings', done: 'Done', quality: 'Picture quality', q: { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' }, qualityNote: 'Changing this reloads the scenery. Your place is kept.', pace: 'Pace', p: { 1: 'True to life', 2: 'Twice', 4: 'Four times' }, paceNote: 'How quickly the road passes. Your legs don’t work any harder.',
    time: 'Time of day', flows: 'Moves with the ride', still: 'Stands still', sound: 'Sound', music: 'Music', distances: 'Distances', km: 'Kilometres', mi: 'Miles', sway: 'Camera sway', on: 'On', off: 'Off',
  },
  photo: { save: 'Save picture', back: 'Back to the ride', saved: 'Picture saved to your downloads.' },
  arrived: { line: (dir: Direction, d: string, t: string, whole?: boolean) => `${dir === 'south' ? 'Imabari' : 'Onomichi'}. You rode ${d} in ${t}${whole ? ', over every bridge between' : ''}.`, again: 'Ride back the other way', finish: 'Finish' },
  toast: { touch: 'Drag to steer. Hold Pedal to go faster.', keys: 'Pedal with W, steer with A and D, or press Space to relax and look around.', back: 'Welcome back. Picking up where you left off.', relax: 'Relax: the bike keeps its own easy pace.', yours: 'You have the pedals.', cams: ['Behind the rider', 'Through your own eyes', 'Alongside', 'Drifting'] },
  error: { gl: 'This browser can’t draw the islands', glNote: 'The game needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari, and check that hardware acceleration is switched on.', lost: 'The graphics driver needs a moment', lostNote: 'Your place is saved. Reload the page to carry on.', load: 'The scenery didn’t load', loadNote: 'Check your connection, then reload the page. Any saved ride is safe.' },
  bikes: {
    cross: { name: 'Cross bike', blurb: 'Light, quick and upright enough to look around. The classic Shimanami rental.', traits: ['Lively', '24 gears'] },
    ebike: { name: 'E-bike', blurb: 'A quiet motor flattens the climbs to every bridge. Assist fades out at 24 km/h, as Japanese law requires.', traits: ['Easy climbs', 'Assist to 24 km/h'] },
    mamachari: { name: 'Mamachari', blurb: 'The family bicycle: a child in the seat behind, shopping in front, a bell and a chaincase. Slow in the best way.', traits: ['Unhurried', '3 gears', 'Child seat'] },
    kids: { name: 'Kids\' mountain bike', blurb: 'Twenty-inch wheels, knobbly tyres, a flag. The islands look bigger from here.', traits: ['Small and sturdy', '6 gears'] },
    cargo: { name: 'Cargo Bike', blurb: 'A long electric bike with a box in front, and the best seat in it. Your passenger sees every bridge first.', traits: ['Steady', 'Assist to 24 km/h', 'Child in the box'] },
  } as Record<BikeId, { name: string; blurb: string; traits: string[] }>,
  hours: (h: number, m: number) => (h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`),
  notices: 'Full licence texts',
  about: [
    'Everything is laid out in metres, where it really is. The road follows real centrelines from the Mukaishima ferry pier to Imabari Station. Bridge spans and tower positions follow published figures and map data. Buildings stand on their real footprints; their looks are imagined. Some citrus groves are inferred from slope and land cover.',
    'Elevation: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.',
    'Roads, coastline, buildings and places: © {osm}, via {overture}. The game’s map data files are derived from them and available under the {odbl}.',
    'Land cover: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium ({ccby}), modified.',
    'The riders are shaped from the MakeHuman base mesh (CC0). Typefaces: Shippori Mincho and Zen Kaku Gothic New (SIL OFL). Models made with Blender, drawn with three.js. All sound and music is made by the game as you ride. {notices}.',
    'This is a game, not a navigation aid.',
  ],
};
export type Words = typeof en;
const ja: Words = {
  lang: 'ja', title: 'しまなみ海道', language: '言語',
  town: { south: '今治', north: '尾道' },
  load: { islands: '島々を並べています', hills: '山を描いています', quality: '画質を変更しています' },
  hud: { relax: 'おまかせ', view: '視点', bell: 'ベル', photo: '写真', menu: 'メニュー', pedal: 'こぐ', brake: 'ブレーキ', openMap: '地図を開く', kmh: 'km/h', mph: 'mph', to: (d, t) => `${t}まで ${d}`, next: (p, d) => `${p}まで ${d}`, seek: '旅の現在地', at: (p, d) => `${p}・${d}` },
  home: {
    lead: (km) => `瀬戸内海を自転車で渡る${km}キロ。島も橋も、実物大で。`, go: '続きから走る', goNote: (at, d, dir, bike) => `${at}・${d}走行・${dir === 'south' ? '今治' : '尾道'}行き・${bike}`, choose: '自転車を選ぶ', bikes: '自転車を選ぶ・新しい旅', map: '地図',
    fresh: '新しい旅', stamps: 'スタンプ帳', settings: '設定', about: 'この地図について', soundOn: '音 オン', soundOff: '音 オフ', soundStart: '音楽を流す',
  },
  garage: { bicycle: '自転車', back: '戻る', plan: '旅の計画へ', rideOn: 'この自転車で走る' },
  plan: {
    title: '旅の計画', direction: '方向', dirs: { south: '尾道 → 今治', north: '今治 → 尾道' }, from: '出発地点', first: { south: 'はじめから：向島の渡船のりば', north: 'はじめから：今治駅' }, onward: (at) => `前回の続き：${at}`, option: (_e, j) => j,
    note: (d, t) => `残り${d}。のんびり走って約${t}です。`, replaces: (at) => `この方向の保存データ（${at}）は上書きされます。`, setOff: (t) => `出発時刻 ${t}`, weather: '天気', wx: { clear: '晴れ', haze: '春霞', cloudy: '晴れ時々くもり' }, start: '出発する',
    heading: { south: '南へ。本州から四国へ渡ります', north: '北へ。四国から本州へ渡ります' }, startPin: (p) => `出発：${p}`, finishPin: (p) => `到着：${p}`, ends: { south: '向島の渡船のりば', north: '今治駅' },
    path: '自転車道と橋', road: '車も通る道',
    map: (a, b) => `ルートの地図。${a}から${b}へ走ります。`,
  },
  pause: { rest: (d, t) => `ひと休み。ここまで${d}を${t}で走りました。`, saved: '現在地はこのブラウザに保存されています。', blocked: 'ブラウザの設定により、現在地を保存できません。', keep: '走り続ける', here: '現在地' },
  stamps: { some: (n, of) => `スタンプ帳：${of}か所のうち${n}か所`, none: 'スタンプ帳：名所を通るとスタンプがもらえます', close: '閉じる' },
  settings: {
    title: '設定', done: '完了', quality: '画質', q: { auto: '自動', low: '低', medium: '中', high: '高', ultra: '最高' }, qualityNote: '変更すると景色を読み込み直します。現在地は保たれます。', pace: '進む速さ', p: { 1: '実際どおり', 2: '2倍', 4: '4倍' }, paceNote: '景色の流れる速さです。こぐ力は変わりません。',
    time: '時刻', flows: '走ると進む', still: '止めておく', sound: '効果音と全体の音量', music: '音楽', distances: '距離の単位', km: 'キロメートル', mi: 'マイル', sway: 'カメラの揺れ', on: 'あり', off: 'なし',
  },
  photo: { save: '写真を保存', back: '旅に戻る', saved: '写真をダウンロードに保存しました。' },
  arrived: { line: (dir, d, t, whole) => `${dir === 'south' ? '今治' : '尾道'}に到着。${whole ? 'すべての橋を渡り、' : ''}${d}を${t}で走りました。`, again: '来た道を戻る', finish: '終わる' },
  toast: { touch: 'ドラッグで曲がります。「こぐ」を押し続けると速くなります。', keys: 'Wでこぐ、AとDで曲がる。スペースキーでおまかせ走行、景色をどうぞ。', back: 'おかえりなさい。前回の続きから走ります。', relax: 'おまかせ：自転車が自分のペースで進みます。', yours: 'ここからは自分でこぎます。', cams: ['うしろから', '自分の目線', '横から', 'ただよう視点'] },
  error: { gl: 'このブラウザでは島々を表示できません', glNote: 'このゲームにはWebGL 2が必要です。最新のChrome、Edge、Firefox、Safariで、ハードウェアアクセラレーションが有効になっているかご確認ください。', lost: '画面の描画が止まりました', lostNote: '現在地は保存されています。ページを再読み込みしてください。', load: '景色を読み込めませんでした', loadNote: '接続を確認して、ページを再読み込みしてください。保存した旅は無事です。' },
  bikes: {
    cross: { name: 'クロスバイク', blurb: '軽くて速く、景色を見渡せる姿勢で乗れます。しまなみ海道のレンタサイクルの定番。', traits: ['軽快', '24段変速'] },
    ebike: { name: '電動アシスト自転車', blurb: '静かなモーターが、橋への上り坂をらくにします。アシストは法律どおり時速24kmまで。', traits: ['坂道らくらく', 'アシストは時速24kmまで'] },
    mamachari: { name: 'ママチャリ', blurb: 'うしろの席に子ども、前かごに買い物。ベルとチェーンカバーもついています。ゆっくりが、いちばん。', traits: ['のんびり', '3段変速', '子ども乗せ付き'] },
    kids: { name: '子ども用マウンテンバイク', blurb: '20インチの車輪にごつごつのタイヤ、旗つき。ここから見る島は、もっと大きい。', traits: ['小さくて丈夫', '6段変速'] },
    cargo: { name: 'カーゴバイク', blurb: '前に大きな箱がついた、長い電動自転車。いちばんいい席は箱の中。どの橋も、子どもが先に見つけます。', traits: ['どっしり', 'アシストは時速24kmまで', '子どもは前の箱に'] },
  },
  hours: (h, m) => (h ? `${h}時間${String(m).padStart(2, '0')}分` : `${m}分`),
  notices: 'ライセンス',
  about: [
    'すべてはメートル単位で、実際の場所に置かれています。道は向島の渡船のりばから今治駅まで、実際の道路の中心線をたどります。橋の支間長や主塔の位置は、公表値と地図データにもとづいています。建物は実際の敷地に建っていますが、外観は想像です。柑橘畑の一部は、斜面と土地被覆から推定しました。',
    '標高：produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.',
    '道路・海岸線・建物・地名：© {osm}、{overture}経由。このゲームの地図データも{odbl}で使えます。',
    '土地被覆：© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium ({ccby}), modified.',
    '乗り手の体はMakeHumanの基本メッシュ（CC0）から作りました。書体：しっぽり明朝、Zen Kaku Gothic New（SIL OFL）。モデルはBlenderで制作し、three.jsで描画しています。音と音楽は、すべてゲームがその場で奏でています。{notices}',
    'これはゲームです。実際の道案内には使えません。',
  ],
};
export const WORDS: Record<Lang, Words> = { en, ja };
/** Landmark notes in Japanese, by English name. The English ones come with the map data. */
export const NOTES_JA: Record<string, string> = {
  'Onomichi Station Pier': '狭い水道を、小さな渡船が何世代にもわたって行き来してきました。向こう岸までは約5分です。',
  'Senkō-ji': '尾道の山の中腹に建つお寺。尾道水道と向島を見下ろします。',
  'Mukaishima West Coast': '瀬戸内海が初めて大きくひらける場所。すぐ沖に岩子島が浮かびます。',
  'Innoshima Bridge': '1983年の開通当時、中央支間770mは日本一の長さでした。自転車は車道の下、トラスの中を走ります。',
  'Innoshima Bridge Memorial Park': '橋を振り返って眺められる、芝生の休憩所です。',
  'Mt. Shirataki': '小さな山の尾根に、約700体の石仏が並びます。',
  'Innoshima Suigun Castle': 'かつてこの海峡を治めた村上氏、いわゆる水軍を紹介するお城風の資料館です。',
  'Ikuchi Bridge': '1991年に完成。当時、支間490mは斜張橋として世界一でした。',
  'Kōsan-ji': '実業家が母をしのんで建てた色鮮やかなお寺。白い大理石の丘があります。',
  'Kōjō-ji Three-Storied Pagoda': '永享4年（1432年）建立の国宝。瀬戸田の港を見守ります。',
  'Setoda Sunset Beach': '西を向いた、800メートルの砂浜です。',
  'Lemon Valley': '瀬戸田は、日本でもっとも知られたレモンの産地です。',
  'Tatara Bridge': '中央支間890m。1999年の開通時は斜張橋として世界一でした。主塔の下で手をたたくと響く音は「鳴き龍」と呼ばれています。',
  'Cyclists\' Sanctuary': '多々羅しまなみ公園に立つ石碑。記念写真の定番です。',
  'Ōyamazumi Shrine': '西の丘を越えたところにある古社。武具と甲冑の収蔵で知られます。',
  'Mt. Hiraki Park': '約千本の桜で知られる丘の上の公園です。',
  'Ōmishima Bridge': 'このルートでいちばん古い橋（1979年）。ただひとつのアーチ橋です。',
  'Hakata S.C. Park': '道の駅と砂浜。伯方の塩のソフトクリームをどうぞ。',
  'Hakata-Ōshima Bridge': '二つでひとつの橋。小さな見近島までは桁橋、その先は吊橋です。',
  'Murakami Kaizoku Museum': '海峡の海の領主、能島村上氏の物語を伝えます。',
  'Yoshiumi Rose Park': '世界中から集めた、数百種のバラが咲きます。',
  'Kirōsan Observatory': '隈研吾が設計した、山に埋もれた展望台。来島海峡から300mの高さです。',
  'Yoshiumi Ikiiki-kan': '海辺で海の幸を。潮流を見に行く船も出ます。',
  'Kurushima-Kaikyō Bridges': '三つの吊橋が連なる約4キロ。日本有数の速い潮流の上を渡ります。',
  'Sunrise Itoyama': '南側のサイクリングターミナル。テラスから橋を正面に望みます。',
  'Imabari Station': '四国側の終点。今治は、タオルと造船のまちです。',
};
let now: Lang = 'en';
export const setLang = (l: Lang) => { now = l; };
export const lang = () => now;
export const T = () => WORDS[now];
/** A place's name in the language being shown. */
export const placeName = (p: { en: string; jp: string }) => (now === 'ja' ? p.jp : p.en);
export const placeNote = (l: { en: string; note: string }) => (now === 'ja' ? (NOTES_JA[l.en] ?? l.note) : l.note);
/** The language a new visitor sees: the first of theirs that we have. */
export const guessLang = (prefs: readonly string[] | undefined): Lang => { for (const p of prefs ?? []) { const c = p.toLowerCase().slice(0, 2); if (c === 'ja' || c === 'en') return c; } return 'en'; };
