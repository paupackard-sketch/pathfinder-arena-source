import { describe, expect, it } from 'vitest';
import { actionArt } from './art';
import { MANEUVERS } from '../engine/maneuvers';

describe('generated card art', () => {
  it('every combat maneuver card in the battle deck has its picture', () => {
    for (const id of Object.keys(MANEUVERS)) expect(actionArt(`mnv:${id}`), id).toBeTruthy();
    for (const id of ['trip:x', 'grapple:x', 'feint:x', 'attack:0', 'full', 'charge:0', 'step', 'move', 'totalDefense']) expect(actionArt(id), id).toBeTruthy();
  });
});
