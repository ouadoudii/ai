import { describe, expect, it } from 'vitest';
import { DailyCheckIn, FoodMoment } from '../../../src/types';
import { mergeVoiceCheckIns, mergeVoiceMoments, mergeVoiceText } from '../../../src/utils/voiceJournalState';

const moment = (id:string,title:string,time:string,notes=''):FoodMoment => ({
  id,title,label:'Meal',category:'lunch',date:'2026-09-18',time,location:'Home',locationCategory:'home',
  imageUrl:'',rating:5,mood:'satisfied',tags:['voice'],notes,createdAt:Number(id.replace(/\D/g,''))||1,
});
const check = (id:string,phase:'morning'|'midday'|'evening',transcript:string,mealTitle?:string):DailyCheckIn => ({
  id,date:'2026-09-18',time:phase==='morning'?'08:00':phase==='midday'?'13:00':'20:00',timeOfDay:phase,
  food:mealTitle?{mealTitle,category:phase==='morning'?'breakfast':phase==='midday'?'lunch':'dinner'}:undefined,
  wellbeing:{voiceTranscription:transcript},createdAt:1,
});

describe('durable voice journal state',()=>{
  it('keeps earlier spoken detail when the same phase is updated later',()=>{
    const result=mergeVoiceCheckIns([check('old','midday','فالغدا كليت كسكس بالخضرة','كسكس بالخضرة')],[check('new','midday','ومن بعد الغدا شربت أتاي','أتاي')]);
    expect(result).toHaveLength(1); expect(result[0].id).toBe('old');
    expect(result[0].wellbeing.voiceTranscription).toContain('فالغدا كليت كسكس بالخضرة');
    expect(result[0].wellbeing.voiceTranscription).toContain('ومن بعد الغدا شربت أتاي');
    expect(result[0].food?.mealTitle).toBe('كسكس بالخضرة · أتاي');
  });

  it.each([
    ['German','Couscous','Salat','Nein, mittags hatte ich nicht Couscous, sondern Salat.'],
    ['English','Couscous','Salad','No, I had not Couscous but Salad for lunch.'],
    ['French','Couscous','Salade','Non, pas Couscous mais Salade à midi.'],
    ['Darija','كسكس','سلطة','لا، ماشي كسكس ولكن سلطة فالغدا.'],
    ['Arabic','كسكس','سلطة','ليس كسكس بل سلطة في الغداء.'],
  ])('replaces a rejected meal for an explicit %s voice correction',(_language,oldMeal,newMeal,transcript)=>{
    const result=mergeVoiceCheckIns([check('old','midday',`Previously: ${oldMeal}`,oldMeal)],[check('new','midday',transcript,newMeal)]);
    expect(result).toHaveLength(1); expect(result[0].id).toBe('old'); expect(result[0].food?.mealTitle).toBe(newMeal); expect(result[0].wellbeing.voiceTranscription).toContain(transcript);
  });

  it.each([
    ['German','Nein, ich habe mittags doch nichts gegessen.'],
    ['English',"No, I didn't eat lunch."],
    ['French',"Non, je n'ai rien mangé à midi."],
    ['Darija','لا، مكلتش والو فالغدا.'],
    ['Arabic','لا، لم آكل الغداء.'],
  ])('clears an existing meal for an explicit %s no-meal correction',(_language,transcript)=>{
    const result=mergeVoiceCheckIns([check('old','midday','I had salad','Salad')],[check('new','midday',transcript)]);
    expect(result).toHaveLength(1); expect(result[0].id).toBe('old'); expect(result[0].food).toBeUndefined(); expect(result[0].wellbeing.voiceTranscription).toContain(transcript);
  });

  it('preserves an existing meal when a partial voice update merely omits food',()=>{
    const result=mergeVoiceCheckIns([check('old','midday','I had salad','Salad')],[check('new','midday','I feel energetic now')]);
    expect(result[0].food?.mealTitle).toBe('Salad');
  });

  it('keeps genuinely additive meal input additive',()=>{
    const result=mergeVoiceCheckIns([check('old','midday','I had couscous','Couscous')],[check('new','midday','I also had yogurt','Yogurt')]);
    expect(result[0].food?.mealTitle).toBe('Couscous · Yogurt');
  });

  it('does not silently replace an ambiguous contradictory meal',()=>{
    const result=mergeVoiceCheckIns([check('old','midday','I had couscous','Couscous')],[check('new','midday','Salad','Salad')]);
    expect(result[0].food?.mealTitle).toBe('Couscous · Salad');
  });

  it.each([
    ['German','Ich war heute sehr gestresst.','Ich war heute entspannt.','Nein, ich war heute eigentlich entspannt, nicht gestresst.'],
    ['English','I was very stressed.','I was relaxed.','No, actually I was relaxed, not stressed.'],
    ['French','J’étais très stressé.','J’étais détendu.','Non, en fait j’étais détendu, pas stressé.'],
    ['Darija','كنت مقلق بزاف.','كنت مرتاح.','لا، فالحقيقة كنت مرتاح، ماشي مقلق.'],
  ])('replaces a contradicted wellbeing note for an explicit %s correction',(_language,oldNote,newNote,transcript)=>{
    const current=check('old','evening','Earlier statement'); current.wellbeing.note=oldNote;
    const incoming=check('new','evening',transcript); incoming.wellbeing.note=newNote;
    const result=mergeVoiceCheckIns([current],[incoming]);
    expect(result[0].wellbeing.note).toBe(newNote);
    expect(result[0].wellbeing.voiceTranscription).toContain(transcript);
  });

  it('keeps genuinely additive wellbeing context instead of replacing it',()=>{
    const current=check('old','evening','I felt relaxed'); current.wellbeing.note='I felt relaxed.';
    const incoming=check('new','evening','I also had a headache'); incoming.wellbeing.note='I also had a headache.';
    const result=mergeVoiceCheckIns([current],[incoming]);
    expect(result[0].wellbeing.note).toBe('I felt relaxed.\nI also had a headache.');
  });

  it.each([
    ['English','Actually I woke up twice; otherwise keep what I told you.'],
    ['German','Ich bin zweimal aufgewacht, sonst bitte alles beibehalten.'],
    ['Darija','فقت مرتين، خلي باقي المعلومات كيف قلتها.'],
  ])('updates only explicitly stated numeric fields for a partial %s voice follow-up',(_language,transcript)=>{
    const current=check('old','morning','I slept 7.5 hours; quality 4, energy 2, stress 4, water 1.');
    current.sleep={durationHours:7.5,quality:4,wakeCount:0};
    current.wellbeing={voiceTranscription:current.wellbeing.voiceTranscription,energyLevel:2,stressLevel:4,waterGlasses:1};
    const incoming=check('new','morning',transcript);
    incoming.sleep={durationHours:6,quality:1,wakeCount:2};
    incoming.wellbeing={voiceTranscription:transcript,energyLevel:5,stressLevel:1,waterGlasses:8};
    incoming.voiceExplicitFields=['sleep.wakeCount'];
    const result=mergeVoiceCheckIns([current],[incoming]);
    expect(result[0].sleep).toEqual({durationHours:7.5,quality:4,wakeCount:2});
    expect(result[0].wellbeing).toMatchObject({energyLevel:2,stressLevel:4,waterGlasses:1});
  });

  it('does not duplicate the same meal when a whole-day recap has no exact clock time',()=>{
    const existing=moment('m1','كسكس بالخضرة','13:15','الغدا كان كسكس بالخضرة'); const recap=moment('m2','كسكس بالخضرة','','عاودت فملخص النهار أن الغدا كان كسكس بالخضرة');
    const result=mergeVoiceMoments([existing],[recap]); expect(result).toHaveLength(1); expect(result[0].id).toBe('m1'); expect(result[0].time).toBe('13:15'); expect(result[0].notes).toContain('الغدا كان كسكس بالخضرة'); expect(result[0].notes).toContain('عاودت فملخص النهار');
  });

  it('keeps genuinely separate repeated meals when both times differ',()=>{
    const result=mergeVoiceMoments([moment('m1','قهوة','10:00')],[moment('m2','قهوة','16:00')]); expect(result).toHaveLength(2); expect(result.map(item=>item.time).sort()).toEqual(['10:00','16:00']);
  });

  it('does not repeat identical transcript text',()=>{ expect(mergeVoiceText('I ate eggs','I ate eggs')).toBe('I ate eggs'); expect(mergeVoiceText('I ate eggs','I ate eggs and bread')).toBe('I ate eggs and bread'); });
});
