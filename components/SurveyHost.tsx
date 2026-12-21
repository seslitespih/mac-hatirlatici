import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView, AppState,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import {
  SURVEY_NOTIF_TYPE, SurveyReason, SurveySource, markSurveyShown, openSurveyFromNotification,
  reasonsFor, scheduleSurveyNotification, setSurveyListener, submitSurvey,
} from '../services/surveyService';

/**
 * "Ne eksik?" anketinin ekrandaki sahibi. Kök düzende BİR KEZ bağlanır (ödeme ekranı
 * açıkken de çalışsın diye sekmelerin dışında). Kurallar: services/surveyService.ts
 */
export default function SurveyHost() {
  const { t } = useTranslation();
  const [source, setSource] = useState<SurveySource | null>(null);
  const response = Notifications.useLastNotificationResponse();

  // Açma istekleri (uygulama içi tetikler + bildirime dokunma)
  useEffect(
    () =>
      setSurveyListener((s) => {
        setSource(s);
        markSurveyShown();
      }),
    [],
  );

  // Anket bildirimine dokunma (uygulama kapalıyken açılış dahil)
  useEffect(() => {
    if (!response) return;
    const req = response.notification.request;
    const data = req.content.data as { tur?: string; kaynak?: SurveySource } | null;
    if (data?.tur !== SURVEY_NOTIF_TYPE) return;
    openSurveyFromNotification(req.identifier, data.kaynak ?? 'bildirim-1gun');
  }, [response]);

  // 1 gün sonraki anket bildirimini kur (bir kez; izin sonradan gelirse sonraki açılışta)
  useEffect(() => {
    const plan = () => scheduleSurveyNotification(t('survey.notifTitle'), t('survey.notifBody'));
    const timer = setTimeout(plan, 3000);   // ilk açılıştaki izin penceresine fırsat ver
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') plan();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [t]);

  return <SurveyModal source={source} onClose={() => setSource(null)} />;
}

function SurveyModal({ source, onClose }: { source: SurveySource | null; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [reason, setReason] = useState<SurveyReason | null>(null);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const visible = source !== null;

  useEffect(() => {
    if (visible) {
      setReason(null);
      setNote('');
      setState('idle');
    }
  }, [visible]);

  const send = async (r: SurveyReason, n: string) => {
    if (!source || state === 'sending') return;
    setState('sending');
    const ok = await submitSurvey(r, source, n, i18n.language);
    setState(ok ? 'sent' : 'failed');
  };

  const pick = (r: SurveyReason) => {
    setReason(r);
    if (r === 'ok') send(r, '');   // memnun: tek dokunuş yeter
  };

  const close = () => {
    // Sebep seçildi ama gönderilmeden kapatıldıysa sebebi yine de gönder (not ne yazıldıysa).
    if (source && reason && state !== 'sent' && state !== 'sending') {
      submitSurvey(reason, source, note, i18n.language).catch(() => {});
    }
    onClose();
  };

  if (!source) return null;
  const title = source === 'bildirim-1gun' ? t('survey.title') : t('survey.titleWhy');

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[s.box, { backgroundColor: colors.bg2, borderTopColor: colors.border }]}>
          <View style={[s.header, { borderBottomColor: colors.border }]}>
            <Text style={[s.title, { color: colors.text }]}>{title}</Text>
            <TouchableOpacity onPress={close} hitSlop={10}>
              <Ionicons name="close" size={20} color={colors.textSub} />
            </TouchableOpacity>
          </View>

          {state === 'sent' ? (
            <View style={s.done}>
              <Ionicons name="checkmark-circle" size={48} color={colors.success} />
              <Text style={[s.doneTxt, { color: colors.text }]}>{t('survey.thanks')}</Text>
              <TouchableOpacity style={[s.btn, { backgroundColor: colors.accent }]} onPress={close}>
                <Text style={s.btnTxt}>{t('feedback.close')}</Text>
              </TouchableOpacity>
            </View>
          ) : reason === null || reason === 'ok' ? (
            <ScrollView contentContainerStyle={s.body}>
              <Text style={[s.desc, { color: colors.textSub }]}>{t('survey.desc')}</Text>
              {reasonsFor(source, Platform.OS).map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[s.option, { backgroundColor: colors.bg1, borderColor: colors.border }]}
                  onPress={() => pick(r)}
                  disabled={state === 'sending'}
                  activeOpacity={0.75}
                >
                  <Text style={[s.optionTxt, { color: colors.text }]}>{t(`survey.reasons.${r}`)}</Text>
                  {state === 'sending' && reason === r
                    ? <ActivityIndicator color={colors.accent} />
                    : <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />}
                </TouchableOpacity>
              ))}
              {state === 'failed' && <Text style={s.err}>{t('feedback.failed')}</Text>}
            </ScrollView>
          ) : (
            <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
              <View style={[s.chip, { borderColor: colors.accent }]}>
                <Text style={[s.chipTxt, { color: colors.accent }]}>{t(`survey.reasons.${reason}`)}</Text>
              </View>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={reason === 'other' ? t('survey.otherPlaceholder') : t('survey.notePlaceholder')}
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={1000}
                autoFocus={reason === 'other'}
                textAlignVertical="top"
                style={[s.input, { color: colors.text, backgroundColor: colors.bg1, borderColor: colors.border }]}
              />
              {state === 'failed' && <Text style={s.err}>{t('feedback.failed')}</Text>}
              <TouchableOpacity
                style={[s.btn, { backgroundColor: colors.accent, opacity: state === 'sending' ? 0.6 : 1 }]}
                onPress={() => send(reason, note)}
                disabled={state === 'sending'}
                activeOpacity={0.85}
              >
                {state === 'sending'
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={s.btnTxt}>{t('survey.send')}</Text>}
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  box: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%', paddingBottom: 28, borderTopWidth: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    paddingHorizontal: 20, paddingVertical: 18, borderBottomWidth: 1,
  },
  title: { fontSize: 16, fontWeight: '700', flex: 1 },
  body: { padding: 20, gap: 10 },
  desc: { fontSize: 13, lineHeight: 19, marginBottom: 4 },
  option: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14,
  },
  optionTxt: { fontSize: 15, flex: 1 },
  chip: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipTxt: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15,
    minHeight: 110, maxHeight: 200,
  },
  err: { color: '#E53935', fontSize: 13 },
  btn: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 4 },
  btnTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  done: { alignItems: 'center', padding: 28, gap: 14 },
  doneTxt: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
