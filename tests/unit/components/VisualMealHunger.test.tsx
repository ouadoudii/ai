import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment } from '../../../src/types';
import { AmbiguousMomentHunger, assertMomentIdentityWritable, assertMomentSnapshotWritable, hasMalformedVisualMealHunger } from '../../../src/utils/momentTags';
import { applyVisualCheckIn } from '../../../src/utils/visualCheckIn';
import { reconcileCheckInFromMomentEdit } from '../../../src/utils/checkInMomentState';
import { mealHungerLabels } from '../../../src/utils/visualMealCatalog';

const date='2026-01-09',now=new Date(2026,0,9,12,0);
const meal:FoodMoment={id:'synthetic-visual',title:'Shakshuka',label:'',date,time:'08:15',createdAt:1,category:'breakfast',imageUrl:'',location:'',tags:['source-checkin:synthetic-check'],mealSelection:{kind:'catalog',id:'shakshuka'},notes:'Exact raw note'};
const withHunger=(value:unknown):FoodMoment=>({...meal,hungerLevel:value} as FoodMoment);
const check:DailyCheckIn={id:'synthetic-check',date,time:'08:15',createdAt:1,timeOfDay:'morning',food:{mealTitle:'Shakshuka',category:'breakfast',hungerBefore:2},wellbeing:{note:'Exact raw note'}};
const invalid=[null,0,6,2.5,'3',false,[],{opaque:'synthetic'}];

describe('visual hunger evidence and write safety',()=>{
  it('uses the exact existing five neutral choices and recognizes only numeric integer levels',()=>{
    expect(mealHungerLabels.en).toEqual(['Not hungry','A little hungry','Moderately hungry','Hungry','Very hungry']);
    expect(mealHungerLabels.ar).toEqual(['غير جائع','جوع خفيف','جوع متوسط','جوع واضح','جوع شديد']);
    for(let i=1;i<=5;i++)expect(hasMalformedVisualMealHunger(withHunger(i))).toBe(false);
    expect(hasMalformedVisualMealHunger(meal)).toBe(false);
    expect(hasMalformedVisualMealHunger(withHunger(undefined))).toBe(false);
  });
  it.each(invalid)('retains opaque visual hunger %j and rejects only ambiguous duplicate identity',value=>{
    const row=withHunger(value),raw=JSON.stringify(row);
    expect(hasMalformedVisualMealHunger(row)).toBe(true);
    expect(hasMalformedVisualMealHunger({...row,mealSelection:undefined})).toBe(false);
    expect(()=>assertMomentSnapshotWritable([row])).not.toThrow();
    for(const rows of [[row,meal],[meal,row]]){
      expect(()=>assertMomentIdentityWritable(rows,meal.id)).toThrow(AmbiguousMomentHunger);
      expect(()=>assertMomentSnapshotWritable(rows)).toThrow(AmbiguousMomentHunger);
      expect(applyVisualCheckIn({moments:rows,checkIns:[]},{date,energyPhase:'midday',meal:{id:meal.id,fullness:'very-full'}},now)).toEqual({ok:false,reason:'changed'});
    }
    const source={moments:[row],checkIns:[]};
    for(const hunger of [null,3])expect(applyVisualCheckIn(source,{date,energyPhase:'midday',energy:3,meal:{id:meal.id,hunger}},now)).toEqual({ok:false,reason:'changed'});
    const result=applyVisualCheckIn(source,{date,energyPhase:'midday',meal:{id:meal.id,fullness:'comfortably-full'}},now);
    expect(result).toEqual({ok:true,data:{moments:[{...row,mealFullness:'comfortably-full'}],checkIns:[]}});
    expect(JSON.stringify(row)).toBe(raw);
    const edited={...row,title:'Changed meal',notes:'Changed note'};
    for(const food of [check.food,{mealTitle:'Shakshuka',category:'breakfast' as const},{mealTitle:'Shakshuka',category:'breakfast' as const,hungerBefore:{opaque:'prior'} as unknown as number}]){
      const linked={...check,food};
      const next=reconcileCheckInFromMomentEdit([linked],row,edited)[0];
      expect(next.food?.mealTitle).toBe('Changed meal');expect(next.wellbeing.note).toBe('Changed note');
      expect(Object.hasOwn(next.food!, 'hungerBefore')).toBe(Object.hasOwn(food!, 'hungerBefore'));
      expect(next.food?.hungerBefore).toBe(food?.hungerBefore);
    }
  });
  it('keeps ordinary valid duplicates and nonvisual legacy hunger semantics unchanged',()=>{
    expect(()=>assertMomentSnapshotWritable([meal,withHunger(4)])).not.toThrow();
    const legacy={...withHunger('3'),mealSelection:undefined};
    expect(()=>assertMomentSnapshotWritable([legacy,{...meal,mealSelection:undefined}])).not.toThrow();
  });
  it('actual valid choice and clear use same field and existing linked reconciliation',()=>{
    const source={moments:[meal],checkIns:[check]};
    for(let hunger=1;hunger<=5;hunger++){
      const changed=applyVisualCheckIn(source,{date,energyPhase:'midday',meal:{id:meal.id,hunger}},now);
      expect(changed).toEqual({ok:true,data:{moments:[{...meal,hungerLevel:hunger}],checkIns:[check]}});
      const next=reconcileCheckInFromMomentEdit([check],meal,withHunger(hunger))[0];
      expect(next.food?.hungerBefore).toBe(hunger);
    }
    const result=applyVisualCheckIn({moments:[withHunger(3)],checkIns:[check]},{date,energyPhase:'midday',meal:{id:meal.id,hunger:null}},now);
    expect(result).toEqual({ok:true,data:{moments:[meal],checkIns:[check]}});
    const cleared=reconcileCheckInFromMomentEdit([check],withHunger(3),meal)[0];
    expect(cleared.food?.hungerBefore).toBeUndefined();
  });
});
