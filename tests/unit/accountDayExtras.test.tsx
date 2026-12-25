import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DailyCheckIn, TimeOfDayPhase } from '../../src/types';
import { AccountDayExtras } from '../../src/components/AccountDayExtras';

const language = vi.hoisted(()=>({ value: 'en' }));
vi.mock('../../src/i18n',()=>({useLanguage:()=>({language:language.value})}));

const day='2026-01-09';
const row=(phase:TimeOfDayPhase):DailyCheckIn=>({id:`prior-${phase}`,date:day,time:'12:00',timeOfDay:phase,wellbeing:{energyLevel:3},createdAt:1});
const noop=()=>{};
const view=(now:Date, rows:DailyCheckIn[], completed:TimeOfDayPhase[]=[])=>renderToString(<AccountDayExtras now={now} checkIns={rows} completed={new Set(completed)} onPhase={noop} onCapture={noop} onSnack={noop}/>);
describe('ordinary account check-ins inside the photo journey',()=>{
  for(const locale of ['ar','en']){
    it(`${locale}: completed phases remain actionable, later phases are withheld, capture and snack remain explicit`,()=>{
      language.value=locale;
      const html=view(new Date(2026,0,9,12),[row('morning')],['morning']);
      expect(html).toMatch(/<button[^>]*data-testid="today-phase-morning"[^>]*data-completed="true"[^>]*>/);
      expect(html).toMatch(/<button[^>]*data-testid="today-phase-midday"[^>]*data-completed="false"[^>]*>/);
      expect(html).not.toContain('data-testid="today-phase-evening"');
      expect(html).toContain('data-testid="today-phase-progress"');
      expect(html).toContain('data-testid="today-add-moment"');
      expect(html).toContain('data-testid="today-snack"');
      expect(html).toContain(locale==='ar'?'راجع أو عدّل':'Review or edit');
      expect(html).not.toContain('data-testid="late-night-evening-catch-up"');
    });
    it(`${locale}: midnight displays only the real prior-day gap and removes it once evening is complete`,()=>{
      language.value=locale;
      const now=new Date(2026,0,10,1);
      const html=view(now,[row('morning')]);
      expect(html).toContain('data-testid="late-night-evening-catch-up" data-target-date="2026-01-09"');
      expect(html).not.toContain('data-testid="today-phase-morning"');
      expect(view(now,[])).not.toContain('data-testid="late-night-evening-catch-up"');
      expect(view(now,[row('morning'),row('evening')])).not.toContain('data-testid="late-night-evening-catch-up"');
      expect(view(new Date(2026,0,10,5),[row('morning')])).not.toContain('data-testid="late-night-evening-catch-up"');
    });
  }
});
