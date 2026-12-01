// The installed app's icon badge (Badging API): how many bases wait for the
// person's confirmation. Only a count the server already sent in the base
// list; nothing is stored. Silently absent where the browser has no badge.

type BadgeNavigator = Navigator & {
  setAppBadge?: (n?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export function setPendingBadge(count: number): void {
  const nav = (typeof navigator === 'undefined' ? undefined : navigator) as BadgeNavigator | undefined;
  if (!nav?.setAppBadge) return;
  const done = count > 0 ? nav.setAppBadge(count) : (nav.clearAppBadge?.() ?? nav.setAppBadge(0));
  void done?.catch(() => {
    /* not installed, or the permission is missing: the badge is a nicety */
  });
}
