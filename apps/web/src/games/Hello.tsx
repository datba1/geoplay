'use client';

import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { addGameText } from '@/lib/gameText';
import { countryName, flagUrl } from '@/lib/geo';
import { CONTINENTS } from '@/lib/continents';
import { mulberry32, shuffle } from '@/lib/rng';
import { GameShell, type GameContext } from '@/components/GameShell';

addGameText({
  en: {
    'hl.rules.1': 'Each round shows “hello” written in a language’s own script. Press Listen to hear it (if your device has that voice).',
    'hl.rules.2': 'Pick the country where people greet each other like that. 10 rounds, 100 points each.',
    'hl.rules.3': 'Easy shows how to read it in Latin letters. Hard picks countries from the same part of the world.',
    'hl.q': 'Where would you hear this?', 'hl.listen': 'Listen', 'hl.noVoice': 'No voice for this language on your device',
    'hl.round': 'Round', 'hl.right': 'Right!', 'hl.wrong': 'Not quite.', 'hl.lang': '{lang} · also spoken in {more}', 'hl.langOnly': '{lang}',
  },
  vi: {
    'hl.rules.1': 'Mỗi lượt có chữ “xin chào” viết bằng chữ của ngôn ngữ đó. Bấm Nghe để nghe đọc (nếu máy có giọng đọc ấy).',
    'hl.rules.2': 'Chọn nước mà người dân chào nhau như vậy. 10 lượt, mỗi lượt 100 điểm.',
    'hl.rules.3': 'Mức Dễ có cách đọc bằng chữ Latinh. Mức Khó chọn các nước cùng khu vực.',
    'hl.q': 'Bạn sẽ nghe câu này ở đâu?', 'hl.listen': 'Nghe', 'hl.noVoice': 'Máy bạn không có giọng đọc cho ngôn ngữ này',
    'hl.round': 'Lượt', 'hl.right': 'Đúng rồi!', 'hl.wrong': 'Chưa đúng.', 'hl.lang': '{lang} · còn được nói ở {more}', 'hl.langOnly': '{lang}',
  },
});

interface Greeting {
  text: string;
  roman: string;
  /** BCP-47 code for speech synthesis */
  bcp: string;
  lang: { en: string; vi: string };
  /** The country used as the answer, then other countries that also use this greeting. */
  countries: string[];
}

const G = (text: string, roman: string, bcp: string, en: string, vi: string, countries: string): Greeting => ({
  text, roman, bcp, lang: { en, vi }, countries: countries.split(' '),
});

const GREETINGS: Greeting[] = [
  G('Xin chào', 'sin chow', 'vi-VN', 'Vietnamese', 'Tiếng Việt', 'VN'),
  G('こんにちは', 'konnichiwa', 'ja-JP', 'Japanese', 'Tiếng Nhật', 'JP'),
  G('안녕하세요', 'annyeonghaseyo', 'ko-KR', 'Korean', 'Tiếng Hàn', 'KR KP'),
  G('你好', 'nǐ hǎo', 'zh-CN', 'Chinese', 'Tiếng Trung', 'CN SG TW'),
  G('สวัสดี', 'sawasdee', 'th-TH', 'Thai', 'Tiếng Thái', 'TH'),
  G('ສະບາຍດີ', 'sabaidee', 'lo-LA', 'Lao', 'Tiếng Lào', 'LA'),
  G('សួស្តី', 'suosdei', 'km-KH', 'Khmer', 'Tiếng Khmer', 'KH'),
  G('မင်္ဂလာပါ', 'mingalaba', 'my-MM', 'Burmese', 'Tiếng Miến Điện', 'MM'),
  G('नमस्ते', 'namaste', 'hi-IN', 'Hindi', 'Tiếng Hindi', 'IN NP'),
  G('ආයුබෝවන්', 'ayubowan', 'si-LK', 'Sinhala', 'Tiếng Sinhala', 'LK'),
  G('Сайн байна уу', 'sain baina uu', 'mn-MN', 'Mongolian', 'Tiếng Mông Cổ', 'MN'),
  G('Selamat pagi', 'selamat pagi', 'id-ID', 'Indonesian / Malay', 'Tiếng Indonesia / Mã Lai', 'ID MY BN'),
  G('Kumusta', 'kumusta', 'fil-PH', 'Filipino', 'Tiếng Philippines', 'PH'),
  G('مرحبا', 'marhaban', 'ar-SA', 'Arabic', 'Tiếng Ả Rập', 'SA EG AE IQ JO MA DZ TN LY SY LB OM QA KW BH YE SD'),
  G('שלום', 'shalom', 'he-IL', 'Hebrew', 'Tiếng Do Thái', 'IL'),
  G('سلام', 'salaam', 'fa-IR', 'Persian', 'Tiếng Ba Tư', 'IR AF'),
  G('Merhaba', 'merhaba', 'tr-TR', 'Turkish', 'Tiếng Thổ Nhĩ Kỳ', 'TR CY'),
  G('Γειά σου', 'yia sou', 'el-GR', 'Greek', 'Tiếng Hy Lạp', 'GR CY'),
  G('Здравствуйте', 'zdravstvuyte', 'ru-RU', 'Russian', 'Tiếng Nga', 'RU BY KZ KG'),
  G('Привіт', 'pryvit', 'uk-UA', 'Ukrainian', 'Tiếng Ukraina', 'UA'),
  G('Здравейте', 'zdraveyte', 'bg-BG', 'Bulgarian', 'Tiếng Bulgaria', 'BG'),
  G('გამარჯობა', 'gamarjoba', 'ka-GE', 'Georgian', 'Tiếng Gruzia', 'GE'),
  G('Բարեւ', 'barev', 'hy-AM', 'Armenian', 'Tiếng Armenia', 'AM'),
  G('Сәлеметсіз бе', 'sälemetsiz be', 'kk-KZ', 'Kazakh', 'Tiếng Kazakh', 'KZ'),
  G('Salom', 'salom', 'uz-UZ', 'Uzbek', 'Tiếng Uzbek', 'UZ'),
  G('ሰላም', 'selam', 'am-ET', 'Amharic', 'Tiếng Amhara', 'ET'),
  G('Habari', 'habari', 'sw-KE', 'Swahili', 'Tiếng Swahili', 'KE TZ UG'),
  G('Sawubona', 'sawubona', 'zu-ZA', 'Zulu', 'Tiếng Zulu', 'ZA'),
  G('Sannu', 'sannu', 'ha-NG', 'Hausa', 'Tiếng Hausa', 'NG NE'),
  G('Guten Tag', 'gooten tahk', 'de-DE', 'German', 'Tiếng Đức', 'DE AT CH LI'),
  G('Bonjour', 'bon-zhoor', 'fr-FR', 'French', 'Tiếng Pháp', 'FR BE CH LU MC CA SN CI'),
  G('Hola', 'oh-la', 'es-ES', 'Spanish', 'Tiếng Tây Ban Nha', 'ES MX AR CO PE CL VE CU EC BO UY PY GT HN SV NI CR PA DO'),
  G('Olá', 'oh-lah', 'pt-PT', 'Portuguese', 'Tiếng Bồ Đào Nha', 'PT BR AO MZ'),
  G('Ciao', 'chow', 'it-IT', 'Italian', 'Tiếng Ý', 'IT SM VA CH'),
  G('Goedendag', 'khoo-den-dakh', 'nl-NL', 'Dutch', 'Tiếng Hà Lan', 'NL BE SR'),
  G('Dzień dobry', 'jen dob-ri', 'pl-PL', 'Polish', 'Tiếng Ba Lan', 'PL'),
  G('Dobrý den', 'dob-ree den', 'cs-CZ', 'Czech', 'Tiếng Séc', 'CZ'),
  G('Jó napot', 'yo nah-pot', 'hu-HU', 'Hungarian', 'Tiếng Hungary', 'HU'),
  G('Bună ziua', 'boo-nuh zee-wa', 'ro-RO', 'Romanian', 'Tiếng Romania', 'RO MD'),
  G('Hyvää päivää', 'hü-vaa pai-vaa', 'fi-FI', 'Finnish', 'Tiếng Phần Lan', 'FI'),
  G('Hej', 'hey', 'sv-SE', 'Swedish', 'Tiếng Thụy Điển', 'SE'),
  G('God dag', 'goo dahg', 'nb-NO', 'Norwegian', 'Tiếng Na Uy', 'NO'),
  G('Halló', 'hal-loh', 'is-IS', 'Icelandic', 'Tiếng Iceland', 'IS'),
  G('Labas', 'lah-bas', 'lt-LT', 'Lithuanian', 'Tiếng Litva', 'LT'),
  G('Tere', 'teh-reh', 'et-EE', 'Estonian', 'Tiếng Estonia', 'EE'),
  G('Sveiki', 'svay-kee', 'lv-LV', 'Latvian', 'Tiếng Latvia', 'LV'),
  G('Dia duit', 'dee-ah gwit', 'ga-IE', 'Irish', 'Tiếng Ireland', 'IE'),
  G('Përshëndetje', 'pur-shun-det-yeh', 'sq-AL', 'Albanian', 'Tiếng Albania', 'AL'),
  G('Kia ora', 'kee-ah aw-rah', 'mi-NZ', 'Māori', 'Tiếng Maori', 'NZ'),
];

const ROUNDS = 10;
const continentOf = (a2: string) => CONTINENTS.find((c) => c.codes.includes(a2))?.id;
const ALL = CONTINENTS.flatMap((c) => c.codes);

/** Speaks a greeting if the device has a voice for its language. */
function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);
  const voiceFor = (bcp: string) => {
    const base = bcp.split('-')[0];
    return voices.find((v) => v.lang.replace('_', '-') === bcp) ?? voices.find((v) => v.lang.toLowerCase().startsWith(base)) ?? null;
  };
  const speak = (g: Greeting) => {
    const v = voiceFor(g.bcp);
    if (!v) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(g.text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = 0.85;
    speechSynthesis.speak(u);
  };
  return { voiceFor, speak };
}

export function Hello({ ctx }: { ctx: GameContext }) {
  const { t, lang } = useI18n();
  const { voiceFor, speak } = useVoices();
  const OPTIONS = ctx.pick(3, 4, 4);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [stamps, setStamps] = useState<string[]>([]);

  const rounds = useMemo(() => {
    const rand = mulberry32(ctx.seed);
    return shuffle(GREETINGS, rand).slice(0, ROUNDS).map((g) => {
      const answer = g.countries[0];
      const region = continentOf(answer);
      const pool = ALL.filter((a2) => !g.countries.includes(a2));
      const same = pool.filter((a2) => continentOf(a2) === region);
      const src = ctx.difficulty === 'hard' && same.length >= OPTIONS ? same : pool;
      return { g, answer, options: shuffle([answer, ...shuffle(src, rand).slice(0, OPTIONS - 1)], rand) };
    });
  }, [ctx.seed, ctx.difficulty, OPTIONS]);

  const r = rounds[idx];
  const choose = (a2: string) => {
    if (picked) return;
    setPicked(a2);
    const ok = a2 === r.answer;
    ctx.hit(ok);
    if (ok) {
      setScore((s) => s + 100);
      setStamps((s) => [...s, a2]);
    }
    speak(r.g);
  };
  const next = () => {
    if (idx + 1 >= rounds.length) {
      ctx.finish(
        { points: score, stamps, meta: { right: stamps.length }, flags: stamps.length === rounds.length ? { 'hl-perfect': true } : undefined },
        { score: String(score), subtitle: `${stamps.length} / ${rounds.length}` },
      );
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  };

  const hasVoice = !!voiceFor(r.g.bcp);
  const more = r.g.countries.slice(1, 5).map((a2) => countryName(a2, lang));

  return (
    <div className="game-layout" style={{ gridTemplateColumns: 'minmax(0,1fr) 240px' }}>
      <div className="card hl-card">
        <p className="muted" style={{ textAlign: 'center', margin: 0 }}>{t('hl.q')}</p>
        <div className="hl-bubble" lang={r.g.bcp}>
          <span className="hl-text">{r.g.text}</span>
          {(ctx.difficulty === 'easy' || picked) && <span className="hl-roman">{r.g.roman}</span>}
        </div>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn btn-sm" disabled={!hasVoice} onClick={() => speak(r.g)} title={hasVoice ? undefined : t('hl.noVoice')}>
            🔊 {t('hl.listen')}
          </button>
          {!hasVoice && <span className="muted small">{t('hl.noVoice')}</span>}
        </div>
        <div className="hl-options" style={{ gridTemplateColumns: `repeat(${OPTIONS === 3 ? 3 : 2}, minmax(0, 1fr))` }}>
          {r.options.map((a2) => (
            <button
              key={a2}
              className={`option hl-opt ${picked ? (a2 === r.answer ? 'right' : a2 === picked ? 'wrong' : 'dim') : ''}`}
              disabled={!!picked}
              onClick={() => choose(a2)}
            >
              <img src={flagUrl(a2)} alt="" width={34} />
              <b>{countryName(a2, lang)}</b>
            </button>
          ))}
        </div>
        {picked && (
          <div className="row" style={{ justifyContent: 'center', marginTop: 12, gap: 12, flexWrap: 'wrap' }}>
            <b className={picked === r.answer ? 'pill-good' : 'pill-bad'}>{picked === r.answer ? t('hl.right') : t('hl.wrong')}</b>
            <span className="muted small">{more.length ? t('hl.lang', { lang: r.g.lang[lang], more: more.join(', ') }) : t('hl.langOnly', { lang: r.g.lang[lang] })}</span>
            <button className="btn btn-primary btn-sm" onClick={next}>{t('common.next')} →</button>
          </div>
        )}
      </div>
      <aside className="side">
        <div className="row">
          <div className="stat-box" style={{ flex: 1 }}><small>{t('hl.round')}</small><b>{idx + 1} / {rounds.length}</b></div>
          <div className="stat-box" style={{ flex: 1 }}><small>{t('common.score')}</small><b>{score}</b></div>
        </div>
      </aside>
    </div>
  );
}

export function HelloPage() {
  return (
    <GameShell slug="hello" rules={['hl.rules.1', 'hl.rules.2', 'hl.rules.3']}>
      {(ctx) => <Hello key={ctx.runId} ctx={ctx} />}
    </GameShell>
  );
}
