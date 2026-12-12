// The server's clock. Tests that need a particular moment set these on globalThis; nothing a request
// sends can change them.
//  - __kcNow: the time for ads (paid views, caps, checks)
//  - __kcSabbathNow: the moment the Sabbath rule is checked at. The spec pins it to a weekday so a run on
//    a Friday evening or a Saturday doesn't pause every ad; Sabbath scenarios move it to the Sabbath.
export const nowMs = () => (typeof globalThis.__kcNow === 'number' ? globalThis.__kcNow : Date.now());
export const sabbathClock = (now) => (typeof globalThis.__kcSabbathNow === 'number' ? globalThis.__kcSabbathNow : now);
