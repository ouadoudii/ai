import type { VoiceLanguage } from '../apiClient';
import { transcribeRecordedAudio } from '../apiClient';
import { transcribeAudio } from './localAi';
import { getUiLanguage } from './uiLanguage';

export async function transcribeVoiceRecording(blob: Blob, language: VoiceLanguage): Promise<string> {
  if (language === 'ar') {
    try {
      return await transcribeRecordedAudio(blob, language, getUiLanguage());
    } catch {
      return transcribeAudio(blob, language);
    }
  }

  return transcribeAudio(blob, language);
}
