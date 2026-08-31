export const OPEN_INSTALL_GUIDE_EVENT = 'korttes:open-install-guide';

export function openInstallGuide(): void {
  window.dispatchEvent(new Event(OPEN_INSTALL_GUIDE_EVENT));
}
