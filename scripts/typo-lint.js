// 誤字の点検（再発防止 2026-12-06・「睦眠（睡眠）」「夕中（夜中）」が国試早押しバトルの試し遊びで見つかった）
// 使い方: node scripts/typo-lint.js [questions.json]          … 誤字の疑いがあれば止まる（npm run check に含む）
//         node scripts/typo-lint.js --rare                    … 全体で1〜2問にしか出ない漢字を一覧（目で見る用・止まらない）
//         node scripts/typo-lint.js <json> --hold --report r.json … 疑いのある問題をjsonから外して公開に出さない（rate-appの毎晩の自動更新用・止めない）
// 見ること:
//   1. よくある変換ミスの辞書（TYPOS に1行ずつ足す）
//   2. 解説の「1.○○ →」の○○が、選択肢の文と違う（例：選択肢「早朝覚醒」・解説「早期覚醒」）
//   3. 「。。」「、、」など記号の重なり、同じ語の連続（「のの」以外）
//   4. 普段の文章に出ない字（CJK拡張A・互換漢字）
//   5. 定期的に --rare で、1〜2問にしか出ない漢字を目で見る（辞書にない変換ミスはここで見つける）
// 確認済みで保留する問題は scripts/consistency-known.json に id と理由を書く。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const rare = args.includes('--rare');
const hold = args.includes('--hold');
const rIdx = args.indexOf('--report');
const reportPath = rIdx >= 0 ? args[rIdx + 1] : null;
const qPath = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--report') || path.join(__dirname, '..', 'src', 'data', 'questions.json');
const kPath = path.join(__dirname, 'consistency-known.json');
const data = JSON.parse(fs.readFileSync(qPath, 'utf-8'));
const known = fs.existsSync(kPath) ? JSON.parse(fs.readFileSync(kPath, 'utf-8')) : {};

// 誤 → 正（見つけたらここに足す）
const TYPOS = [
  ['睦眠', '睡眠'], ['睦て', '寝て'], ['夕中に', '夜中に'],
  ['既住歴', '既往歴'], ['既住', '既往'], ['往診断', '診断'], ['血糖値値', '血糖値'],
  ['抹消', '末梢'], ['末消', '末梢'], ['未梢', '末梢'], ['浮主', '浮腫'], ['浮種', '浮腫'],
  ['褥創', '褥瘡'], ['嚥下障碍', '嚥下障害'], ['膀洸', '膀胱'], ['謄胱', '膀胱'],
  ['脾蔵', '脾臓'], ['肝蔵', '肝臓'], ['腎蔵', '腎臓'], ['心蔵', '心臓'],
  ['関接', '関節'], ['間節', '関節'], ['抗体価価', '抗体価'], ['挿管管', '挿管'],
  ['副腎皮質ホルモンホルモン', '副腎皮質ホルモン'], ['低下下', '低下'], ['上昇昇', '上昇'],
  ['看護しは', '看護師は'], ['蓋白', '蛋白'], ['慣性特定', '慢性特定'], ['抗抗', '抵抗'], ['覚って', '覆って'], ['排水の自立', '排泄の自立'], ['排水自立', '排泄自立'], ['按る', '握る'], ['高顕', '高額'], ['欴', '未'], ['患者さ ん', '患者さん'], ['ナトリム', 'ナトリウム'], ['カリム', 'カリウム'],
];

const text = q => [q.question, ...(q.choices || []), q.explanation || ''].join('\n');
const norm = s => String(s).normalize('NFKC').replace(/\s+/g, '').replace(/[〈<（(].*?[>〉)）]/g, '').replace(/[。．.、，,「」『』]/g, '').replace(/[～~]/g, '〜').replace(/[—―ー－-]/g, '-');
const dist = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return d[a.length][b.length]; };

const hits = [];
for (const q of data.questions) {
  const t = text(q);
  for (const [bad, good] of TYPOS) {
    if (t.includes(bad)) hits.push({ q, msg: `「${bad}」→「${good}」では？` });
  }
  // 解説の番号行と選択肢の照合
  for (const l of String(q.explanation || '').split(/<br\s*\/?>|\n/)) {
    const m = l.match(/^\s*(\d+)[.．]\s*(.*?)\s*→\s*[○×✕〇]/);
    if (!m) continue;
    const ch = (q.choices || [])[Number(m[1]) - 1];
    if (ch == null) continue;
    const a = norm(m[2]), b = norm(ch);
    // 言い換え（短くまとめた等）は拾わず、1〜2字だけ違う＝打ち間違いの疑いだけ拾う
    if (a && b && a !== b && Math.abs(a.length - b.length) <= 1 && dist(a, b) <= 2 && dist(a, b) * 3 <= b.length) hits.push({ q, msg: `解説${m[1]}の「${m[2]}」が選択肢「${ch}」と違う` });
  }
  // 普段の文章に出ない字（CJK拡張A：「㚢異」など文字化け・変換ミス）
  const odd = t.match(/[\u3400-\u4dbf\uf900-\ufaff]/);
  if (odd) hits.push({ q, msg: `めずらしい字「${odd[0]}」（…${t.slice(Math.max(0, t.indexOf(odd[0]) - 6), t.indexOf(odd[0]) + 6).replace(/\n/g, ' ')}…）` });
  const dup = t.match(/。。|、、|([一-龥]{2,})\1|(.{6,}。)\2/);
  if (dup) hits.push({ q, msg: `重なり「${dup[0]}」` });
}

if (rare) {
  const cnt = new Map();
  for (const q of data.questions) for (const k of new Set(text(q).match(/[一-龥]/g) || [])) cnt.set(k, (cnt.get(k) || 0) + 1);
  console.log('\n🔎 全体で1〜2問にしか出ない漢字（変換ミスが混ざりやすい）');
  for (const q of data.questions) {
    const t = text(q);
    for (const k of new Set(t.match(/[一-龥]/g) || [])) {
      if (cnt.get(k) > 2) continue;
      const i = t.indexOf(k);
      console.log(`  ${k}  …${t.slice(Math.max(0, i - 8), i + 9).replace(/\n|<br\s*\/?>/g, ' ')}…  [${q.id.slice(-12)}]`);
    }
  }
  process.exit(0);
}

const fresh = hits.filter(h => !known[h.q.id]);
if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(fresh.map(h => ({ id: h.q.id, msg: h.msg, q: h.q.question.slice(0, 40) })), null, 2));
if (hold && fresh.length) {
  const bad = new Set(fresh.map(h => h.q.id));
  data.questions = data.questions.filter(q => !bad.has(q.id));
  for (const k of ["totalQuestions", "totalCount"]) if (data[k] != null) data[k] = data.questions.length;
  if (Array.isArray(data.rates)) for (const r of data.rates) r.count = data.questions.filter(q => q.rate === r.rate).length;
  fs.writeFileSync(qPath, JSON.stringify(data, null, 2), 'utf-8');
}
console.log(`\n🔎 誤字の点検: 辞書${TYPOS.length}語＋解説と選択肢の照合 × ${data.questions.length}問`);
if (fresh.length === 0) { console.log('  ✅ 誤字の疑いは見つかりませんでした\n'); process.exit(0); }
console.log(`\n  ⚠️ 誤字の疑い: ${fresh.length}件`);
for (const h of fresh) {
  console.log(`  - [${h.q.category}] ${h.q.question.slice(0, 40).replace(/\n/g, ' ')}`);
  console.log(`      id: ${h.q.id}`);
  console.log(`      ${h.msg}`);
}
console.log('\n  → Notionの「問題文」「解説」を直してから、もう一度取り込んでください。\n');
if (hold) { console.log(`  （${new Set(fresh.map(h => h.q.id)).size}問を公開から外しました。Notionで直すと次の取り込みで戻ります）\n`); process.exit(0); }
process.exit(1);
