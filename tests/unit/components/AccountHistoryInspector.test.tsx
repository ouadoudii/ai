import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GuestReviewCards, GuestReviewPicker, GuestDayReview } from '../../../src/components/GuestDayReview';
import { getGuestDayReviews } from '../../../src/utils/guestDayReview';
import type { FoodMoment } from '../../../src/types';

const locale=vi.hoisted(()=>({value:'en' as 'en'|'ar'}));
vi.mock('../../../src/i18n',()=>({useLanguage:()=>({language:locale.value})}));
const rawMeal=(id:string,date:string):FoodMoment=>({id,date,createdAt:Date.parse(date+'T09:00:00Z'),category:'breakfast',time:'09:00',title:'Shakshuka',label:'Meal',imageUrl:'',location:'',tags:[],mealSelection:{kind:'catalog',id:'shakshuka'}});
const days=getGuestDayReviews([8,7,6,5,4,3].map(n=>rawMeal('day-'+n,'2026-01-0'+n)),[],new Date('2026-01-09T12:00:00Z'),'account');
const picker=(choice:string|undefined,initialChoice:string|null,explicitChoice:boolean)=>renderToStaticMarkup(<GuestReviewPicker days={days} initialChoice={initialChoice} explicitChoice={explicitChoice} triggerRef={React.createRef<HTMLButtonElement>()} onReview={vi.fn()} accountChoice={choice===undefined?undefined:{value:choice,onChange:vi.fn()}}/>);
describe('recorded history inspector optional controls',()=>{
  for(const lang of ['en','ar'] as const){
    it(`shows one exact selected recent card and no selection for older days (${lang})`,()=>{
      locale.value=lang;
      const render=(selectedDate?:string)=>renderToStaticMarkup(<GuestReviewCards days={days} selectedDate={selectedDate} cardRef={vi.fn()} onReview={vi.fn()}/>);
      const html=render('2026-01-07');
      expect(html.match(/data-testid="guest-history-card-/g)).toHaveLength(5);
      expect(html).toMatch(/data-testid="guest-history-card-2026-01-07"[^>]*aria-current="date"/);
      expect(html.match(/aria-current="date"/g)).toHaveLength(1);
      expect(render('2026-01-03')).not.toContain('aria-current');
      expect(render()).not.toContain('aria-current');
    });
    it(`keeps an explicit single account picker and never falls back from an invalid choice (${lang})`,()=>{
      locale.value=lang;
      const selected=picker('2026-01-03','2026-01-08',true);
      expect(selected.match(/<select\b/g)).toHaveLength(1);
      expect(selected.match(/<option\b/g)).toHaveLength(7);
      expect(selected).toMatch(/<option value="2026-01-03" selected=""/);
      expect(selected).not.toMatch(/data-testid="guest-review-open" disabled=""/);
      for(const choice of ['', '2026-01-02']){
        const blank=picker(choice,'2026-01-08',true);
        expect(blank).toMatch(/<option value="" disabled="" selected=""/);
        expect(blank).toMatch(/data-testid="guest-review-open" disabled=""/);
        expect(blank).not.toMatch(/<option value="2026-01-08" selected=""/);
      }
    });
    it(`retains the original non-account picker and report defaults (${lang})`,()=>{
      locale.value=lang;
      const html=picker(undefined,null,false);
      expect(html).toMatch(/<option value="2026-01-08" selected=""/);
      expect(html.match(/<option\b/g)).toHaveLength(6);
      expect(html).not.toMatch(/data-testid="guest-review-open" disabled=""/);
      const props={day:days[0],onBack:vi.fn(),headingRef:React.createRef<HTMLHeadingElement>(),onSelectMeal:vi.fn()};
      const guest=renderToStaticMarkup(<GuestDayReview {...props}/>);
      const account=renderToStaticMarkup(<GuestDayReview {...props} account backToHistory/>);
      expect(guest).toContain('data-testid="guest-day-review"');
      expect(guest).not.toContain('data-history-date');
      expect(guest).not.toContain('xl:max-w-none');
      expect(account).toContain('data-testid="account-day-report"');
      expect(account).toContain('data-history-date="2026-01-08"');
      expect(account).toContain('xl:max-w-none');
    });
  }
});
