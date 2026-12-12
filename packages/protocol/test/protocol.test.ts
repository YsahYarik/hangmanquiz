import { describe, expect, it } from 'vitest';
import { isValidRoomCode, normalizeRoomCode, parseClientMessage, ROOM_CODE_ALPHABET } from '../src/index';

describe('parseClientMessage', () => {
  it('elfogad érvényes üzeneteket', () => {
    expect(parseClientMessage('{"t":"pick","char":"a","tickNo":3,"actionId":"x1"}')).toEqual({
      t: 'pick', char: 'a', tickNo: 3, actionId: 'x1',
    });
    expect(parseClientMessage('{"t":"start"}')).toEqual({ t: 'start' });
    expect(parseClientMessage('{"t":"update_config","config":{"mode":"babelgram","languages":["hu","pl"],"helperMode":"puzzle"}}')).toEqual({
      t: 'update_config', config: { mode: 'babelgram', languages: ['hu', 'pl'], helperMode: 'puzzle' },
    });
    expect(parseClientMessage('{"t":"join_room","code":"ACDE","name":"B","avatar":"fox","lang":"pl"}')).toMatchObject({ lang: 'pl' });
    expect(parseClientMessage('{"t":"create_room","name":"Anna","avatar":"fox","config":{"lives":3}}')).toEqual({
      t: 'create_room', name: 'Anna', avatar: 'fox', config: { lives: 3 },
    });
  });
  it('elutasítja a hibásakat', () => {
    for (const raw of ['nem json', '[]', '{"t":"pick","char":"a"}', '{"t":"ismeretlen"}',
      '{"t":"update_config","config":{"lives":"sok"}}', '{"t":"stay_for_next","stays":1}', '{"t":"update_config","config":{"languages":["xx"]}}',
      '{"t":"join_room","code":"ACDE","name":"B","avatar":"fox","lang":"ru"}', 'x'.repeat(5000)]) {
      expect(parseClientMessage(raw)).toBeNull();
    }
  });
});

describe('szobakód', () => {
  it('nincs benne félreérthető karakter', () => {
    for (const c of '0O1IL5S2Z8B') expect(ROOM_CODE_ALPHABET).not.toContain(c);
  });
  it('normalizál és ellenőriz', () => {
    expect(normalizeRoomCode(' ac-d4 ')).toBe('ACD4');
    expect(isValidRoomCode('ACD4')).toBe(true);
    expect(isValidRoomCode('AC0D')).toBe(false);
  });
});
