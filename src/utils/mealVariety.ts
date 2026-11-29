import type { FoodMoment } from '../types';
import { dishIdentity } from './dishIdentity';

export interface MealVarietyInsight { mealCount:number; distinctMealCount:number; distinctRatio:number; }
const isDemoMoment=(moment:FoodMoment)=>/^moment-\d{1,2}$/.test(moment.id);

export function getMealVarietyInsight(moments:FoodMoment[],windowSize=10,minimumMeals=6):MealVarietyInsight|null{
 const eligible=moments.filter(moment=>!isDemoMoment(moment)).flatMap(moment=>{const key=dishIdentity(moment);return key?[{key,moment}]:[];}).sort((a,b)=>(b.moment.createdAt||0)-(a.moment.createdAt||0)).slice(0,Math.max(0,windowSize));
 if(eligible.length<Math.max(1,minimumMeals))return null;
 const distinctMealCount=new Set(eligible.map(({key})=>key)).size;
 return {mealCount:eligible.length,distinctMealCount,distinctRatio:distinctMealCount/eligible.length};
}
