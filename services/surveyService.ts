/**
 * "Ne eksik?" anketi — tek soru, düğmeli; cevap geri bildirim sunucusu üzerinden
 * geliştiricinin e-postasına gider (reviewService.sendFeedback, ilk satır "ANKET: …").
 *
 * NEDEN: Android'de haftada ~17 indirmeye ~15 silme var. Silen kişiye sonradan ulaşılamaz
 * (e-posta yok; Apple/Google uygulamaya "silindi" demez) → silmeden ÖNCE sorulur.
 *
 * Ne zaman sorulur:
 *  1. Bu sürümün ilk açılışından ~2 gün sonra (Esat: "2-3 gün") telefonun kurduğu TEK yerel bildirim
 *     (sunucu gerekmez). Silmeler çoğunlukla ilk günlerde → erken sorar. Eski kullanıcıya da
 *     güncellemeden sonra bir kez sorulmuş olur. Bildirime dokununca anket açılır.
 *  2. Uygulamadan bildirimleri kapatınca.
 *  3. Son favori takımını çıkarınca (en az 2 gün kullandıysa).
 *  2 ve 3 en çok 60 günde bir. Anket bir kez gösterilince bekleyen 1. bildirim iptal edilir.
 *
 * Mağaza kuralı: anket mağaza puan penceresini TETİKLEMEZ ve cevaba göre kimse mağazaya
 * yönlendirilmez (yalnız memnunu mağazaya göndermek Google'da yasak).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { getUsageDays, sendFeedback } from './reviewService';
import { getCountry, getNotificationsEnabled, getSelectedTeams } from './storageService';
import {
  SURVEY_NOTIF_TYPE, SurveyReason, SurveySource, droppedLastTeam, shouldAskInApp, surveyFireTime,
  surveyMessage,
} from './surveyRules';

export type { SurveyReason, SurveySource } from './surveyRules';
export { SURVEY_NOTIF_TYPE, reasonsFor } from './surveyRules';

const K = {
  planned: 'anket_planlandi',      // 2 gün sonraki bildirim kuruldu ya da artık gerekmiyor
  notifId: 'anket_bildirim_id',
  lastShown: 'anket_son_gosterim', // ms
  answered: 'anket_cevap',         // ms
  lastTap: 'anket_son_dokunus',    // işlenmiş bildirim kimliği
};

const num = async (key: string) => parseInt((await AsyncStorage.getItem(key)) ?? '0', 10) || 0;

// ─── Açma isteği: ekrandaki SurveyHost dinler ────────────────────────────────

type Listener = (source: SurveySource) => void;
let listener: Listener | null = null;
let pending: SurveySource | null = null;
let shownThisSession = false;

/** SurveyHost bağlanır; dönen fonksiyon bağlantıyı keser. Erken gelen istek bekletilir. */
export function setSurveyListener(l: Listener): () => void {
  listener = l;
  if (pending) {
    const p = pending;
    pending = null;
    l(p);
  }
  return () => {
    if (listener === l) listener = null;
  };
}

function emit(source: SurveySource) {
  shownThisSession = true;
  if (listener) listener(source);
  else pending = source;
}

/** Bu oturumda anket açıldıysa mağaza puan penceresi aynı oturumda açılmasın. */
export function surveyShownThisSession(): boolean {
  return shownThisSession;
}

/** Anket bildirimine dokunuldu → her zaman aç (aynı bildirim ikinci kez açmaz). */
export async function openSurveyFromNotification(id: string, source: SurveySource): Promise<void> {
  try {
    if (id && (await AsyncStorage.getItem(K.lastTap)) === id) return;
    if (id) await AsyncStorage.setItem(K.lastTap, id);
  } catch {}
  emit(source);
}

/** Uygulama içi tetik: kurala uyuyorsa aç. */
async function askInApp(source: SurveySource): Promise<void> {
  try {
    if (!shouldAskInApp({ nowMs: Date.now(), lastShownMs: await num(K.lastShown) })) return;
    emit(source);
  } catch {}
}

/** Kullanıcı uygulamadan bildirimleri kapattı. */
export function onNotificationsTurnedOff(): void {
  askInApp('bildirim-kapatti');
}

/** Takım listesi değişti: son takımı da çıkardıysa sor. */
export async function onTeamsChanged(before: number, after: number): Promise<void> {
  if (after !== 0 || before < 1) return;
  const usageDays = await getUsageDays();
  if (droppedLastTeam({ before, after, usageDays })) askInApp('takim-birakti');
}

/** Anket ekranda göründü: zamanı yaz, bekleyen anket bildirimini iptal et. */
export async function markSurveyShown(): Promise<void> {
  try {
    await AsyncStorage.multiSet([[K.lastShown, String(Date.now())], [K.planned, '1']]);
    const id = await AsyncStorage.getItem(K.notifId);
    if (id) {
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
      await AsyncStorage.removeItem(K.notifId);
    }
  } catch {}
}

// ─── 2 gün sonraki anket bildirimi ───────────────────────────────────────────

/**
 * Bu sürümün ilk açılışında bir kez kurulur. Bildirim izni yoksa ya da kullanıcı
 * uygulamada bildirimleri kapattıysa kurmaz; izin sonra verilirse sonraki açılışta kurar.
 */
export async function scheduleSurveyNotification(title: string, body: string): Promise<void> {
  try {
    if (await AsyncStorage.getItem(K.planned)) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    if (!(await getNotificationsEnabled())) return;

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        data: { tur: SURVEY_NOTIF_TYPE, kaynak: 'bildirim-2gun' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: surveyFireTime(Date.now()),
      },
    });
    await AsyncStorage.multiSet([[K.planned, '1'], [K.notifId, id]]);
  } catch {}
}

// ─── Gönderim ────────────────────────────────────────────────────────────────

/** Cevabı gönderir. Ulaştıysa true. */
export async function submitSurvey(
  reason: SurveyReason,
  source: SurveySource,
  note: string,
  lang: string,
): Promise<boolean> {
  let message: string;
  try {
    message = surveyMessage({
      reason,
      source,
      note,
      country: (await getCountry()) ?? '',
      teams: await getSelectedTeams(),
      usageDays: await getUsageDays(),
    });
  } catch {
    message = surveyMessage({ reason, source, note, country: '', teams: [], usageDays: 0 });
  }
  const ok = await sendFeedback(message, '', lang);
  if (ok) AsyncStorage.setItem(K.answered, String(Date.now())).catch(() => {});
  return ok;
}
