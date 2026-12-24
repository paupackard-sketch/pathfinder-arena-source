// Online play: the connection to Supabase Realtime (nothing is stored there) and to the portal around the game.
import { supabaseTransport, type Transport } from '../../net/rooms/transport';
import { connectPortal, roomFromAddress } from '../../net/rooms/portal-link';
import { tabClientId } from '../../net/rooms/rooms';
import libUrl from '../../net/rooms/vendor/supabase.js?url';

// Supabase's *publishable* key: public by design.
const URL_ = 'https://tdjdgnrlrdjvnjhrcndc.supabase.co';
const KEY = 'sb_publishable_YmHRmVOMV7dxFy-Hmj0BMw_SXyWOa6s';

export const clientId = tabClientId('pfarena.client');
/** `?lobby=qa1`: a separate list of rooms for tests, so players never see them. */
export const lobbySuffix = (new URLSearchParams(location.search).get('lobby') ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
export const invitedTo = roomFromAddress();
export const portal = connectPortal();

let ready: Promise<Transport> | null = null;
/** The online library is only loaded when somebody plays online. */
export function online(): Promise<Transport> {
  ready ??= new Promise<Transport>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = libUrl;
    s.onload = () => resolve(supabaseTransport(URL_, KEY));
    s.onerror = () => { ready = null; s.remove(); reject(new Error('offline')); };
    document.head.append(s);
  });
  return ready;
}
