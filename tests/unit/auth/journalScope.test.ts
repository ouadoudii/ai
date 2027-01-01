import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeScope, transitionScope, restoreScopeSession, scopedJournal, readJournal, JOURNAL_SCOPE_KEY, MODE_KEY, JOURNAL_QUARANTINE_KEY, JournalConflict } from '../../../src/auth/journalScope';

import { installGuestActivationReceiptFixture } from './guestActivationReceiptFixture';

describe('journal-scope generation and locking', () => {
  let records: Map<string, string>;
  beforeEach(() => {
    installGuestActivationReceiptFixture();
    records = new Map();
    const store = {
      getItem: (key: string) => records.get(key) ?? null,
      setItem: (key: string, value: string) => { records.set(key, value); },
      removeItem: (key: string) => { records.delete(key); },
    };
    vi.stubGlobal('localStorage', store);
    let tail: Promise<unknown> = Promise.resolve();
    vi.stubGlobal('navigator', { locks: { request: (_name: string, _opts: unknown, task: () => unknown) => {
      const current = tail.then(task);
      tail = current.catch(() => undefined);
      return current;
    } } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('retains the same scope on another tab startup and serializes writers', async () => {
    records.set(MODE_KEY, 'guest');
    const [a, b] = await Promise.all([initializeScope(), initializeScope()]);
    expect(a).toEqual(b);
    const add = (value: string) => scopedJournal(a, () => {
      const previous = records.get('test') ?? '';
      records.set('test', previous + value);
    });
    await Promise.all([add('a'), add('b')]);
    expect(records.get('test')).toBe('ab');
  });

  it('refuses to start queued initialization after fatal cancellation without altering raw journal or scope', async () => {
    records.set(MODE_KEY, 'guest');
    records.set('nimmapp_moments_v1', '[{"id":"legacy","title":"private","date":"2026-12-24","time":""}]');
    records.set('nimmapp_moments_v2','[]');
    const before = [...records];
    let active = true;
    const pending = initializeScope(() => active);
    active = false;
    await expect(pending).rejects.toBeInstanceOf(JournalConflict);
    expect([...records]).toEqual(before);
  });

  it('invalidates an old guest even after returning to guest (ABA), clears legacy and baseline', async () => {
    records.set(MODE_KEY, 'guest');
    const old = await initializeScope();
    records.set('nimmapp_moments_v2', '[]');
    records.set('nimmapp_cloud_sync_baseline_v2', 'guest baseline');
    const account = await transitionScope(old, 'account', { user:{ id:'synthetic' }, access_token:'dummy', refresh_token:'dummy' });
    expect(account.mode).toBe('account');
    expect(records.has('nimmapp_moments_v2')).toBe(false);
    expect(records.has('nimmapp_cloud_sync_baseline_v2')).toBe(false);
    const choice = await transitionScope(account, 'choice', null);
    const guest = await transitionScope(choice, 'guest', null);
    expect(guest.generation).not.toBe(old.generation);
    const writer = vi.fn();
    await expect(scopedJournal(old, writer)).rejects.toBeInstanceOf(JournalConflict);
    expect(writer).not.toHaveBeenCalled();
    await expect(scopedJournal(guest, () => true)).resolves.toBe(true);
  });

  it('fails closed if clearing a previous scope fails, including on reload', async () => {
    records.set(MODE_KEY, 'guest');
    const initial = await initializeScope();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => records.get(key) ?? null,
      setItem: (key: string, value: string) => records.set(key,value),
      removeItem: () => { throw new Error('blocked'); },
    });
    await expect(transitionScope(initial,'account',{user:{id:'another'},access_token:'dummy',refresh_token:'dummy'})).rejects.toThrow('blocked');
    expect(JSON.parse(records.get(JOURNAL_SCOPE_KEY)!).mode).toBe('blocked');
    expect(records.get(MODE_KEY)).toBe('guest');
    await expect(initializeScope()).rejects.toBeInstanceOf(JournalConflict);
    await expect(scopedJournal(initial, () => true)).rejects.toBeInstanceOf(JournalConflict);
  });

  it('migrates former journal once and cannot import a stale v1 tab after identity switches', async () => {
    records.set(MODE_KEY, 'guest');
    const legacy={id:'legacy',title:'Private guest',date:'2026-12-24',time:''};
    records.set('nimmapp_moments_v1', JSON.stringify([legacy]));
    const guest=await initializeScope();
    expect((await scopedJournal(guest,readJournal)).moments).toEqual([legacy]);
    expect(records.has('nimmapp_moments_v1')).toBe(false);
    const account=await transitionScope(guest,'account',{user:{id:'synthetic'},access_token:'dummy',refresh_token:'dummy'});
    records.set('nimmapp_moments_v1', JSON.stringify([legacy]));
    expect(await initializeScope()).toEqual(account);
    expect((await scopedJournal(account,readJournal)).moments).toEqual([]);
    const choice=await transitionScope(account,'choice',null);
    const nextGuest=await transitionScope(choice,'guest',null);
    records.set('nimmapp_moments_v1', JSON.stringify([{...legacy,title:'Private account'}]));
    expect((await scopedJournal(nextGuest,readJournal)).moments).toEqual([]);
  });

  it('quarantines exact unknown pre-scope account data rather than importing it', async () => {
    records.set(MODE_KEY, 'account');
    records.set('cary_auth_session_v1', JSON.stringify({user:{id:'account'},access_token:'dummy',refresh_token:'dummy'}));
    const raw='[{"id":"unknown","title":"Private old history","date":"2026-12-24","time":""}]';
    records.set('nimmapp_moments_v1',raw);
    records.set('nimmapp_checkins_v2','[{"unknown":true}]');
    const account=await initializeScope();
    expect((await scopedJournal(account,readJournal)).moments).toEqual([]);
    expect(JSON.parse(records.get(JOURNAL_QUARANTINE_KEY)!)).toContainEqual({key:'nimmapp_moments_v1',raw});
    expect(JSON.parse(records.get(JOURNAL_QUARANTINE_KEY)!)).toContainEqual({key:'nimmapp_checkins_v2',raw:'[{"unknown":true}]'});
    expect(records.get('nimmapp_moments_v1')).toBe(raw);
    expect(records.has('nimmapp_checkins_v2')).toBe(false);
  });

  it('does not remove source bytes or activate on quota failure during quarantine', async () => {
    records.set(MODE_KEY,'account');
    records.set('cary_auth_session_v1',JSON.stringify({user:{id:'account'},access_token:'dummy',refresh_token:'dummy'}));
    records.set('nimmapp_moments_v1','[{"unknown":true}]');
    vi.stubGlobal('localStorage',{
      getItem:(key:string)=>records.get(key)??null,
      setItem:()=>{throw new Error('quota')},
      removeItem:(key:string)=>records.delete(key),
    });
    await expect(initializeScope()).rejects.toMatchObject({reason:'quarantine-unverified',message:''});
    expect(records.get('nimmapp_moments_v1')).toBe('[{"unknown":true}]');
    expect(records.has(JOURNAL_SCOPE_KEY)).toBe(false);
  });

  it('quarantines prior cloud-baseline history even if old mode now says guest', async () => {
    records.set(MODE_KEY, 'guest');
    const raw='[{"id":"unknown","title":"Prior account","date":"2026-12-24","time":""}]';
    records.set('nimmapp_moments_v1',raw);
    records.set('nimmapp_cloud_sync_baseline_v1','{"moments":[],"checkIns":[]}');
    const guest=await initializeScope();
    expect((await scopedJournal(guest,readJournal)).moments).toEqual([]);
    expect(JSON.parse(records.get(JOURNAL_QUARANTINE_KEY)!)).toContainEqual({key:'nimmapp_moments_v1',raw});
    expect(records.get('nimmapp_moments_v1')).toBe(raw);
  });

  it('blocks malformed former guest journal migration without removing its original bytes', async () => {
    records.set(MODE_KEY, 'guest');
    const raw='[{"id":"legitimate","title":"Soup","date":"2026-12-24","time":""},null]';
    records.set('nimmapp_moments_v1',raw);
    await expect(initializeScope()).rejects.toBeInstanceOf(JournalConflict);
    expect(records.get('nimmapp_moments_v1')).toBe(raw);
    expect(records.has(JOURNAL_SCOPE_KEY)).toBe(false);
  });

  it('rejects malformed or unreadable auth rather than treating it as clean guest provenance', async () => {
    records.set(MODE_KEY,'guest');
    const original='[{"id":"private","title":"Prior record","date":"2026-12-24","time":""}]';
    records.set('nimmapp_moments_v1',original);
    records.set('cary_auth_session_v1','{"user":{}}');
    const malformed = await initializeScope().catch(error=>error);
    expect(malformed).toBeInstanceOf(JournalConflict);
    expect(malformed).toMatchObject({reason:'credential-unverified',message:''});
    expect(records.get('nimmapp_moments_v1')).toBe(original);
    expect(records.has(JOURNAL_SCOPE_KEY)).toBe(false);
    vi.stubGlobal('localStorage',{
      getItem:(key:string)=>{if(key==='cary_auth_session_v1')throw new Error('inaccessible');return records.get(key)??null;},
      setItem:(key:string,value:string)=>records.set(key,value),
      removeItem:(key:string)=>records.delete(key),
    });
    await expect(initializeScope()).rejects.toMatchObject({reason:'storage-unreadable',message:''});
    expect(records.get('nimmapp_moments_v1')).toBe(original);
    expect(records.has(JOURNAL_SCOPE_KEY)).toBe(false);
  });

  it('detects a silently ineffective scope clearance before account activation', async () => {
    records.set(MODE_KEY,'guest');
    const guest=await initializeScope();
    const raw='[{"id":"private","title":"Private guest","date":"2026-12-24","time":""}]';
    records.set('nimmapp_moments_v2',raw);
    vi.stubGlobal('localStorage',{
      getItem:(key:string)=>records.get(key)??null,
      setItem:(key:string,value:string)=>records.set(key,value),
      removeItem:(key:string)=>{if(key!=='nimmapp_moments_v2')records.delete(key);},
    });
    await expect(transitionScope(guest,'account',{user:{id:'qa'},access_token:'synthetic',refresh_token:'synthetic'})).rejects.toBeInstanceOf(JournalConflict);
    expect(records.get('nimmapp_moments_v2')).toBe(raw);
    expect(JSON.parse(records.get(JOURNAL_SCOPE_KEY)!).mode).toBe('blocked');
    expect(records.get(MODE_KEY)).toBe('guest');
  });

  it('rejects silent quarantine removal without exposing unknown v2 bytes to an account', async () => {
    records.set(MODE_KEY,'account');
    records.set('cary_auth_session_v1',JSON.stringify({user:{id:'qa'},access_token:'synthetic',refresh_token:'synthetic'}));
    const raw='[{"id":"unknown","title":"Unknown history","date":"2026-12-24","time":""}]';
    records.set('nimmapp_moments_v2',raw);
    vi.stubGlobal('localStorage',{
      getItem:(key:string)=>records.get(key)??null,
      setItem:(key:string,value:string)=>records.set(key,value),
      removeItem:()=>{},
    });
    await expect(initializeScope()).rejects.toBeInstanceOf(JournalConflict);
    expect(records.get('nimmapp_moments_v2')).toBe(raw);
    expect(JSON.parse(records.get(JOURNAL_QUARANTINE_KEY)!)).toContainEqual({key:'nimmapp_moments_v2',raw});
    expect(records.has(JOURNAL_SCOPE_KEY)).toBe(false);
  });

  it('locks owned cache without loss if a refreshed credential lacks a valid provider user', async () => {
    records.set(MODE_KEY,'account');
    records.set('cary_auth_session_v1',JSON.stringify({user:{id:'qa'},access_token:'synthetic-expired',refresh_token:'synthetic-refresh',expires_at:1}));
    const scope=await initializeScope();
    const raw='[{"id":"known","title":"Known account history","date":"2026-12-24","time":""}]';
    records.set('nimmapp_moments_v2',raw);
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({access_token:'synthetic',refresh_token:'synthetic',user:null})}));
    const result=await restoreScopeSession(scope);
    expect(result.session).toBeNull();
    expect(result.scope).toMatchObject({mode:'locked-account',accountId:'qa'});
    expect(records.get('nimmapp_moments_v2')).toBe(raw);
    await expect(scopedJournal(scope,readJournal)).rejects.toBeInstanceOf(JournalConflict);
  });

  it('never sanitizes a corrupt owned account cache into possible cloud deletions', async () => {
    records.set(MODE_KEY,'account');
    records.set('cary_auth_session_v1',JSON.stringify({user:{id:'qa'},access_token:'synthetic',refresh_token:'synthetic'}));
    const account=await initializeScope();
    const raw='[{"id":"valid","title":"Soup","date":"2026-12-24","time":""},{"id":"corrupted"}]';
    const baseline='{"moments":[{"id":"corrupted","title":"Previously valid","date":"2026-12-24","time":""}],"checkIns":[]}';
    records.set('nimmapp_moments_v2',raw);records.set('nimmapp_cloud_sync_baseline_v2',baseline);
    await expect(initializeScope()).rejects.toBeInstanceOf(JournalConflict);
    expect(records.get('nimmapp_moments_v2')).toBe(raw);
    expect(records.get('nimmapp_cloud_sync_baseline_v2')).toBe(baseline);
    await expect(scopedJournal(account,readJournal)).rejects.toBeInstanceOf(JournalConflict);
  });

  it('rejects malformed successful login credentials before invalidating or clearing guest records', async () => {
    records.set(MODE_KEY,'guest');
    const guest=await initializeScope();
    const raw='[{"id":"guest","title":"Private guest entry","date":"2026-12-24","time":""}]';
    records.set('nimmapp_moments_v2',raw);
    for(const session of [
      {user:{id:'qa'},access_token:'',refresh_token:'synthetic'},
      {user:{id:'qa'},access_token:'synthetic',refresh_token:''},
      {user:{id:''},access_token:'synthetic',refresh_token:'synthetic'},
    ])await expect(transitionScope(guest,'account',session)).rejects.toBeInstanceOf(JournalConflict);
    expect(records.get('nimmapp_moments_v2')).toBe(raw);
    expect(JSON.parse(records.get(JOURNAL_SCOPE_KEY)!)).toEqual(guest);
    expect(records.get(MODE_KEY)).toBe('guest');
    expect(records.has('cary_auth_session_v1')).toBe(false);
  });

  it('does not silently write without browser locks', async () => {
    vi.stubGlobal('navigator', {});
    await expect(initializeScope()).rejects.toBeInstanceOf(JournalConflict);
    expect(records.has(JOURNAL_SCOPE_KEY)).toBe(false);
  });
});
