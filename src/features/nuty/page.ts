// The Nuty tab: Kraken's side of Nuty (approving tastes, QR codes). Not released yet: shown only in `npm run dev`.

import { el } from '../../ui/dom';

/**
 * Written on the page, so it is in the code of this feature: scripts/check-release.mjs fails the live build if it
 * finds it there, i.e. if Nuty reached the published files before its release.
 */
export const NUTY_RELEASE_MARK = 'nuty-not-released-yet';

export function showNutyPage(root: HTMLElement): void {
  root.dataset.release = NUTY_RELEASE_MARK;
  root.replaceChildren(
    el('div', { class: 'page-head' }, el('h2', {}, 'Nuty')),
    el('p', {}, 'Tu będzie Nuty: smaki, które klienci czują w naszych kawach, i kody QR na torebki.'),
    el('p', { class: 'muted' }, 'Widoczne tylko w wersji roboczej na Twoim komputerze. Na stronie Krakena tej zakładki jeszcze nie ma.'),
  );
}
