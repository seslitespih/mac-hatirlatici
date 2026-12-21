// "Ne eksik?" anketinin saf kuralları. Çalıştır: node --test scripts/anket-kurallari.test.mjs
// (Node 22.18+ .ts dosyasını tip açıklamalarını atarak doğrudan yükler.)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  surveyFireTime, shouldAskInApp, droppedLastTeam, reasonsFor, surveyMessage, SURVEY_RULES,
  REASON_LABEL_TR,
} from '../services/surveyRules.ts';

const GUN = 86_400_000;
const yerel = (y, a, g, s, d = 0) => new Date(y, a - 1, g, s, d).getTime();

test('anket bildirimi ~2 gün sonra, gündüz saatinde', () => {
  // öğleden sonra açılış → 2 gün sonra aynı saat
  assert.equal(surveyFireTime(yerel(2026, 12, 21, 15, 30)).getTime(), yerel(2026, 12, 23, 15, 30));
  // gece 01:00 açılış → 2 gün sonra 10:00 (sabah erken çalmasın)
  assert.equal(surveyFireTime(yerel(2026, 12, 21, 1, 0)).getTime(), yerel(2026, 12, 23, 10, 0));
  // 23:00 açılış → 2 gün sonra 19:00 (gece çalmasın; yine de ~44 saat sonra)
  const t = surveyFireTime(yerel(2026, 12, 21, 23, 0));
  assert.equal(t.getTime(), yerel(2026, 12, 23, 19, 0));
  assert.ok(t.getTime() - yerel(2026, 12, 21, 23, 0) >= 44 * 3_600_000);
  // 21:00 sınırı → 19:00
  assert.equal(surveyFireTime(yerel(2026, 12, 21, 21, 0)).getHours(), 19);
  assert.equal(surveyFireTime(yerel(2026, 12, 21, 20, 59)).getHours(), 20);
  // ay sonu geçişi
  assert.equal(surveyFireTime(yerel(2026, 12, 30, 12, 0)).getTime(), yerel(2027, 1, 1, 12, 0));
});

test('uygulama içinden en çok 60 günde bir sorulur', () => {
  const simdi = yerel(2026, 12, 21, 12);
  assert.equal(shouldAskInApp({ nowMs: simdi, lastShownMs: 0 }), true);
  assert.equal(shouldAskInApp({ nowMs: simdi, lastShownMs: simdi - 10 * GUN }), false);
  assert.equal(shouldAskInApp({ nowMs: simdi, lastShownMs: simdi - SURVEY_RULES.inAppGapMs }), true);
});

test('son takımı çıkarınca sorulur, ilk günün deneme yanılmasında sorulmaz', () => {
  assert.equal(droppedLastTeam({ before: 1, after: 0, usageDays: 5 }), true);
  assert.equal(droppedLastTeam({ before: 3, after: 0, usageDays: 2 }), true);
  assert.equal(droppedLastTeam({ before: 1, after: 0, usageDays: 1 }), false);   // ilk gün
  assert.equal(droppedLastTeam({ before: 2, after: 1, usageDays: 9 }), false);   // hâlâ takımı var
  assert.equal(droppedLastTeam({ before: 0, after: 0, usageDays: 9 }), false);
});

test('seçenekler: kaynak ve platforma göre', () => {
  const birGun = reasonsFor('bildirim-2gun', 'android');
  assert.equal(birGun[0], 'ok');
  assert.ok(!birGun.includes('price'));   // Android ücretsiz
  assert.ok(!birGun.includes('pause'));
  assert.equal(birGun.at(-1), 'other');

  const ios = reasonsFor('bildirim-2gun', 'ios');
  assert.ok(ios.includes('price'));

  const kapatti = reasonsFor('bildirim-kapatti', 'android');
  assert.ok(!kapatti.includes('ok'));     // bildirimi kapatana "işine yarıyor mu" sorulmaz
  assert.ok(kapatti.includes('pause'));
  for (const r of [...ios, ...kapatti]) assert.ok(REASON_LABEL_TR[r], r);
});

test('e-posta gövdesi Esat için Türkçe ve aranabilir', () => {
  const m = surveyMessage({
    reason: 'wrong_channel', source: 'bildirim-2gun', note: '  beIN değil ENTV verdi ',
    country: 'DZ', teams: ['mca', 'crb'], usageDays: 3,
  });
  const satir = m.split('\n');
  assert.equal(satir[0], 'ANKET: Kanal bilgisi yanlıştı');
  assert.equal(satir[1], 'Not: beIN değil ENTV verdi');
  assert.ok(m.includes('Uygulama ülkesi: DZ'));
  assert.ok(m.includes('Favori takımlar: mca, crb'));
  assert.ok(m.includes('2 gün sonra'));

  const bos = surveyMessage({ reason: 'ok', source: 'takim-birakti', note: '', country: '', teams: [], usageDays: 0 });
  assert.ok(bos.includes('Not: (yazmadı)'));
  assert.ok(bos.includes('Favori takımlar: (yok)'));
});
