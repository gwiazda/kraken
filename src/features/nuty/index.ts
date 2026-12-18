// Public interface of the Nuty feature (docs/REQUIREMENTS.md section 9). Code outside `features/nuty/` imports only
// this file, and only behind `__NUTY_ENABLED__` (not released yet: the live build leaves it out).

export { NUTY_RELEASE_MARK, showNutyPage } from './page';
