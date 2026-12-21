/**
 * "Ne eksik?" anketinin saf kuralları — React Native'e bağımlı değil, düz Node ile test edilir
 * (scripts/anket-kurallari.test.mjs).
 */

export type SurveySource = 'bildirim-2gun' | 'bildirim-kapatti' | 'takim-birakti';

export type SurveyReason =
  | 'ok'
  | 'wrong_channel'
  | 'missing_team'
  | 'no_notification'
  | 'too_many'
  | 'price'
  | 'pause'
  | 'other';

/** Anket bildiriminin data.tur değeri — notificationService bu bildirimi toplu silmede atlar. */
export const SURVEY_NOTIF_TYPE = 'anket';

const DAY_MS = 86_400_000;

export const SURVEY_RULES = {
  /** Uygulama içinden sorma (bildirim kapatma, son takımı çıkarma) en çok bu aralıkla */
  inAppGapMs: 60 * DAY_MS,
  /** Son takımı çıkarınca sormak için en az kaç farklı gün kullanmış olmalı (ilk kurulumda deneme yanılma sorulmasın) */
  minDaysForTeamDrop: 2,
  /** Anket bildirimi ilk açılıştan kaç gün sonra (Esat 21 Ara: "2-3 gün sonra") */
  notifDelayDays: 2,
  /** Anket bildirimi bu saatlerin dışına düşmesin (yerel saat) */
  earliestHour: 10,
  latestHour: 21,
  /** Saat bu aralığın dışına düşerse buraya çekilir */
  eveningHour: 19,
};

/** Anket bildiriminin zamanı: ~2 gün sonra, gece yarısı ya da sabah erken çalmasın. */
export function surveyFireTime(fromMs: number): Date {
  const d = new Date(fromMs + SURVEY_RULES.notifDelayDays * DAY_MS);
  const h = d.getHours();
  if (h < SURVEY_RULES.earliestHour) d.setHours(SURVEY_RULES.earliestHour, 0, 0, 0);
  else if (h >= SURVEY_RULES.latestHour) d.setHours(SURVEY_RULES.eveningHour, 0, 0, 0);
  return d;
}

/** Uygulama içi tetiklerde (bildirim kapatma / son takımı çıkarma) şimdi sorulsun mu? */
export function shouldAskInApp(p: { nowMs: number; lastShownMs: number }): boolean {
  if (p.lastShownMs <= 0) return true;
  return p.nowMs - p.lastShownMs >= SURVEY_RULES.inAppGapMs;
}

/** Son favori takımını çıkardı mı (ve ilk günlerin deneme yanılması değil mi)? */
export function droppedLastTeam(p: { before: number; after: number; usageDays: number }): boolean {
  return p.before >= 1 && p.after === 0 && p.usageDays >= SURVEY_RULES.minDaysForTeamDrop;
}

/**
 * Gösterilecek seçenekler.
 * - "İşime yarıyor" yalnız 2 gün sonraki ankette (bildirimi kapatana "işine yarıyor mu" sorulmaz).
 * - "Ücretli olması" yalnız iPhone'da (Android ücretsiz).
 * - "Ara veriyorum" yalnız uygulama içi tetiklerde.
 */
export function reasonsFor(source: SurveySource, platform: string): SurveyReason[] {
  const r: SurveyReason[] = [];
  if (source === 'bildirim-2gun') r.push('ok');
  r.push('wrong_channel', 'missing_team', 'no_notification', 'too_many');
  if (platform === 'ios') r.push('price');
  if (source !== 'bildirim-2gun') r.push('pause');
  r.push('other');
  return r;
}

/** E-postada Esat'ın okuyacağı Türkçe etiketler (kullanıcının dili ne olursa olsun). */
export const REASON_LABEL_TR: Record<SurveyReason, string> = {
  ok: '👍 İşime yarıyor',
  wrong_channel: 'Kanal bilgisi yanlıştı',
  missing_team: 'Takımım ya da ligim yok',
  no_notification: 'Bildirim gelmedi ya da geç geldi',
  too_many: 'Çok fazla bildirim',
  price: 'Ücretli olması',
  pause: 'Sadece ara veriyor',
  other: 'Başka bir şey',
};

export const SOURCE_LABEL_TR: Record<SurveySource, string> = {
  'bildirim-2gun': '2 gün sonra gelen anket bildirimi',
  'bildirim-kapatti': 'Uygulamadan bildirimleri kapattı',
  'takim-birakti': 'Son favori takımını çıkardı',
};

/** E-posta gövdesi: ilk satır "ANKET: …" — Gmail'de aranabilsin. */
export function surveyMessage(p: {
  reason: SurveyReason;
  source: SurveySource;
  note: string;
  country: string;
  teams: string[];
  usageDays: number;
}): string {
  const note = p.note.trim();
  return [
    `ANKET: ${REASON_LABEL_TR[p.reason]}`,
    `Not: ${note || '(yazmadı)'}`,
    '',
    `Nerede soruldu : ${SOURCE_LABEL_TR[p.source]}`,
    `Uygulama ülkesi: ${p.country || '?'}`,
    `Favori takımlar: ${p.teams.length ? p.teams.join(', ') : '(yok)'}`,
    `Kullanım günü  : ${p.usageDays}`,
  ].join('\n');
}
