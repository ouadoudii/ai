import type { AppLanguage } from '../i18n';

export function browserSpeechLocale(language: AppLanguage): string {
  if (language === 'ar') return 'ar';
  if (language === 'de') return 'de-DE';
  if (language === 'fr') return 'fr-FR';
  return 'en-US';
}

export function voiceCopy(language: AppLanguage) {
  if (language === 'ar') return {
    back:'رجوع', close:'إغلاق', title:'قل ماذا أكلت', subtitle:'تحدث بطريقتك — العربية أو الدارجة أو أي لهجة عربية.',
    start:'ابدأ التسجيل', stop:'إيقاف التسجيل', idle:'اضغط وابدأ الكلام', processing:'جارٍ تحويل التسجيل إلى نص…', recording:'التسجيل جارٍ',
    permission:'نحتاج إذن الميكروفون للتسجيل.', unsupported:'التسجيل الصوتي غير مدعوم في هذا المتصفح.',
    noSpeech:'لم نفهم الكلام. جرّب مرة أخرى وتكلم بوضوح.', failed:'تعذر التعرف على الكلام. جرّب مرة أخرى.'
  };
  if (language === 'de') return {
    back:'Zurück', close:'Schließen', title:'Erzähl mir, was du gegessen hast', subtitle:'Sprich ganz natürlich auf Deutsch.',
    start:'Aufnahme starten', stop:'Aufnahme stoppen', idle:'Tippen und sprechen', processing:'Aufnahme wird verstanden…', recording:'Aufnahme läuft',
    permission:'Für die Aufnahme wird Mikrofonzugriff benötigt.', unsupported:'Sprachaufnahme wird von diesem Browser nicht unterstützt.',
    noSpeech:'Ich konnte dich nicht verstehen. Versuch es noch einmal und sprich deutlich.', failed:'Spracherkennung fehlgeschlagen. Versuch es noch einmal.'
  };
  if (language === 'fr') return {
    back:'Retour', close:'Fermer', title:'Raconte-moi ce que tu as mangé', subtitle:'Parle naturellement en français.',
    start:'Démarrer l’enregistrement', stop:'Arrêter l’enregistrement', idle:'Appuie et commence à parler', processing:'Nous comprenons ton enregistrement…', recording:'Enregistrement en cours',
    permission:'L’accès au microphone est nécessaire pour enregistrer.', unsupported:'L’enregistrement vocal n’est pas pris en charge par ce navigateur.',
    noSpeech:'Nous n’avons pas compris. Réessaie en parlant clairement.', failed:'La reconnaissance vocale a échoué. Réessaie.'
  };
  return {
    back:'Back', close:'Close', title:'Tell me what you had', subtitle:'Speak naturally — Arabic, Darija or English.',
    start:'Start recording', stop:'Stop recording', idle:'Tap and start speaking', processing:'Transcribing the recording…', recording:'Recording in progress',
    permission:'Microphone permission is needed to record.', unsupported:'Voice recording is not supported in this browser.',
    noSpeech:'We could not understand that. Try again and speak clearly.', failed:'Speech recognition failed. Try again.'
  };
}
