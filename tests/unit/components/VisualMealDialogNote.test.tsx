import { describe, expect, it } from 'vitest';
import { resolveVisualMealNote } from '../../../src/components/VisualMealDialog';

const changed = (value:string) => ({value,edited:true,cleared:false});
const untouched = (value:string) => ({value,edited:false,cleared:false});
const cleared = {value:'',edited:true,cleared:true};

describe('visual meal note edit intent',()=>{
  it.each([undefined,'',' \t ','one\r\ntwo\rthree','x'.repeat(601)])('leaves exact original value or absence untouched: %j',original=>{
    const presented=(original??'').replace(/\r\n?/g,'\n');
    expect(resolveVisualMealNote(original,untouched(presented))).toEqual({kind:'untouched'});
    expect(resolveVisualMealNote(original,changed(presented))).toEqual({kind:'untouched'});
  });
  it.each([null,1,false,['opaque'],{opaque:'synthetic'}])('never permits rewriting a malformed note: %j',original=>{
    expect(resolveVisualMealNote(original,untouched(''))).toEqual({kind:'untouched'});
    expect(resolveVisualMealNote(original,changed('new'))).toEqual({kind:'untouched'});
    expect(resolveVisualMealNote(original,cleared)).toEqual({kind:'untouched'});
  });
  it('preserves actual changed Unicode, spacing and multiline text',()=>{
    const value='  ملاحظة 😀\nsecond line  ';
    expect(resolveVisualMealNote(undefined,changed(value))).toEqual({kind:'replace',value});
    expect(resolveVisualMealNote('prior',changed(value))).toEqual({kind:'replace',value});
  });
  it('clears only on explicit clear or changed blank value, not unchanged empty/whitespace',()=>{
    for(const original of ['old','','  '])expect(resolveVisualMealNote(original,cleared)).toEqual({kind:'clear'});
    expect(resolveVisualMealNote('old',changed(' \n '))).toEqual({kind:'clear'});
    expect(resolveVisualMealNote(undefined,changed(''))).toEqual({kind:'untouched'});
    expect(resolveVisualMealNote('   ',changed('   '))).toEqual({kind:'untouched'});
  });
  it('rejects >600 UTF-16 units only for changed content, without truncation',()=>{
    const limit='😀'.repeat(299)+'\nX', over=limit+'x';
    expect(limit.length).toBe(600);expect(over.length).toBe(601);
    expect(resolveVisualMealNote(undefined,changed(limit))).toEqual({kind:'replace',value:limit});
    expect(resolveVisualMealNote(undefined,changed(over))).toEqual({kind:'too-long'});
    expect(resolveVisualMealNote(undefined,changed(' '.repeat(601)))).toEqual({kind:'too-long'});
    expect(resolveVisualMealNote(over,changed(over))).toEqual({kind:'untouched'});
    expect(resolveVisualMealNote(over,changed(limit))).toEqual({kind:'replace',value:limit});
  });
});
