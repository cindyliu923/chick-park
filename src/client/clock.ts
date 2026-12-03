// The shared clock. Rides, the band, the cinema and ball games all run off the time,
// so every player has to agree on it. Phones' clocks can be a few seconds off, so we
// line ours up with the server's when we connect.
let offset = 0;
/** seconds on the server's clock */
export const sharedNow = () => (Date.now() + offset) / 1000;
/** called with the server's time (ms) as it says hello */
export function syncClock(serverMs: number) {
  if (Number.isFinite(serverMs)) offset = serverMs - Date.now();
}
