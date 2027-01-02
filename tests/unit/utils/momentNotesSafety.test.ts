import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MomentCard } from '../../../src/components/MomentCard';
import { LanguageProvider } from '../../../src/i18n';
import type { DailyCheckIn, FoodMoment } from '../../../src/types';
import { AmbiguousMomentNotes, assertMomentIdentityWritable, assertMomentSnapshotWritable, hasMalformedMomentNote, momentMetadataForView, preserveMalformedMomentNote, readMomentNote } from '../../../src/utils/momentTags';
import { filterMoments } from '../../../src/utils/momentFilters';
import { reconcileCheckInFromMomentEdit } from '../../../src/utils/checkInMomentState';
import { mergeVoiceJournalState, mergeVoiceMoments } from '../../../src/utils/voiceJournalState';

const row: FoodMoment = {id:'synthetic-meal',title:'Meal',category:'breakfast',date:'2026-01-09',time:'08:15',createdAt:1767946500000,imageUrl:'',label:'Meal',location:'',tags:[]};
const invalid = [null, {opaque:'synthetic-not-for-display'}, ['synthetic-not-for-display'], 123, false, true];
const withNote = (notes: unknown): FoodMoment => ({...row, notes} as FoodMoment);
const check: DailyCheckIn = {id:'synthetic-check',date:row.date,time:row.time,createdAt:row.createdAt,timeOfDay:'morning',food:{mealTitle:'Meal',category:'breakfast'},wellbeing:{note:'Prior check-in note'}};

describe('optional note evidence and opaque raw preservation',()=>{
  it.each(['', '  note  ', ' ملاحظة عربية  ', 'café\nsecond line'])('retains the exact legitimate string %j',note=>{
    const original=withNote(note);
    expect(readMomentNote(note)).toBe(note);
    expect(hasMalformedMomentNote(note)).toBe(false);
    expect(momentMetadataForView(original)).toBe(original);
    const edited={...row,notes:'Revised'};
    expect(preserveMalformedMomentNote(edited,original)).toBe(edited);
  });
  it('does not invent a missing note',()=>{
    expect(readMomentNote(undefined)).toBeUndefined();
    expect(hasMalformedMomentNote(undefined)).toBe(false);
    expect(momentMetadataForView(row)).toBe(row);
    expect(Object.hasOwn(momentMetadataForView(row),'notes')).toBe(false);
  });
  it.each(invalid)('omits unsupported note %j only in presentation and requests',note=>{
    const original=withNote(note),raw=JSON.stringify(original);
    expect(readMomentNote(note)).toBeUndefined();
    expect(hasMalformedMomentNote(note)).toBe(true);
    expect(Object.hasOwn(momentMetadataForView(original),'notes')).toBe(false);
    expect(momentMetadataForView(original)).toEqual(row);
    expect(JSON.stringify(original)).toBe(raw);
    expect(preserveMalformedMomentNote({...row,title:'Revised',notes:undefined},original)).toEqual({...original,title:'Revised'});
    expect(preserveMalformedMomentNote({...row},original).notes).toBe(note);
    expect(()=>assertMomentSnapshotWritable([original])).not.toThrow();
    for(const search of ['object object','synthetic-not-for-display','123','false','true']){
      for(const scope of ['all','notes'] as const)expect(filterMoments([original],'all',search,'all',new Date(),scope)).toEqual([]);
    }
  });
  it.each(['ar','en'])('renders the actual MomentCard with only genuine note evidence in %s',locale=>{
    vi.stubGlobal('localStorage',{getItem:()=>locale});
    try {
      const render=(moment:FoodMoment)=>renderToStaticMarkup(React.createElement(LanguageProvider,null,
        React.createElement(MomentCard,{moment,onSelect:()=>{},onEdit:()=>{},onDelete:()=>{},onToggleFavorite:()=>{}})));
      for(const value of invalid){
        const html=render(withNote(value));
        expect(html).not.toContain('synthetic-not-for-display');
        expect(html).not.toContain('[object Object]');
      }
      expect(render(withNote('  Valid note العربية  '))).toContain('  Valid note العربية  ');
    } finally { vi.unstubAllGlobals(); }
  });
  it('only indexes valid note evidence in both modes',()=>{
    const valid=withNote('  Café العربية  '),opaque={...withNote(['Café العربية']),id:'other'};
    for(const scope of ['all','notes'] as const)expect(filterMoments([valid,opaque],'all','cafe','all',new Date(),scope)).toEqual([valid]);
  });
  it('rejects duplicate identity in either order before a snapshot write',()=>{
    const malformed=withNote({opaque:1});
    for(const rows of [[row,malformed],[malformed,row]]){
      expect(()=>assertMomentIdentityWritable(rows,row.id)).toThrow(AmbiguousMomentNotes);
      expect(()=>assertMomentSnapshotWritable(rows)).toThrow(AmbiguousMomentNotes);
    }
    expect(()=>assertMomentSnapshotWritable([row,{...row}])).not.toThrow();
  });
  it.each([{note:'Prior note'},{note:null},{}])('preserves linked wellbeing note presence/value %j and updates unrelated fields',wellbeing=>{
    const linked={...withNote({opaque:'keep'}),tags:['source-checkin:synthetic-check']};
    const original={...check,wellbeing} as DailyCheckIn;
    const edited={...linked,title:'New meal title'};
    const next=reconcileCheckInFromMomentEdit([original],linked,edited)[0];
    expect(next.food?.mealTitle).toBe('New meal title');
    expect(Object.hasOwn(next.wellbeing,'note')).toBe(Object.hasOwn(wellbeing,'note'));
    expect(next.wellbeing.note).toEqual(wellbeing.note);
    expect(reconcileCheckInFromMomentEdit([original],linked,{...edited,notes:'New note'})[0].wellbeing.note).toBe('New note');
  });
  it.each(invalid)('rejects malformed voice notes before append or merge %j without mutating existing rows',note=>{
    const malformed=withNote(note),valid=withNote('New note');
    const before=JSON.stringify(malformed);
    expect(()=>mergeVoiceMoments([malformed],[valid])).toThrow(AmbiguousMomentNotes);
    expect(()=>mergeVoiceMoments([row],[malformed])).toThrow(AmbiguousMomentNotes);
    expect(()=>mergeVoiceMoments([],[malformed])).toThrow(AmbiguousMomentNotes);
    expect(()=>mergeVoiceMoments([malformed],[{...valid,title:'Different meal'}])).toThrow(AmbiguousMomentNotes);
    expect(()=>mergeVoiceJournalState([malformed],[check],[{...valid,id:'new',title:'Other valid meal'},valid],[])).toThrow(AmbiguousMomentNotes);
    expect(JSON.stringify(malformed)).toBe(before);
  });
  it('retains the existing valid voice merge and unrelated opaque row',()=>{
    const malformed={...withNote(null),id:'unrelated',title:'Unrelated'};
    const next=mergeVoiceMoments([withNote('First'),malformed],[withNote('Second')]);
    expect(next[0].notes).toBe('First\nSecond');
    expect(next[1]).toBe(malformed);
  });
});
