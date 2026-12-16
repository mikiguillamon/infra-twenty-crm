type MenuItem = {
  id: string;
  folderId?: string | null;
  userWorkspaceId?: string | null;
  adminOnly?: boolean;
};

// Presentation only. Never write the filtered or annotated array to the
// metadata store, which is shared by tabs and also used for rollback.
export const visibleNavigationItems = <T extends MenuItem>(
  items: T[], admin: boolean, restricted: readonly string[] | null | undefined,
): T[] => {
  if (!restricted) return [];
  if (!restricted.length) return items;
  const hidden = new Set(restricted);
  if (admin) {
    return items.map(item => !item.userWorkspaceId && hidden.has(item.id)
      ? { ...item, adminOnly: true } : item);
  }
  // Twenty supports a single level of folders. Personal favorites are
  // separate entries and retain their own object-level permissions.
  return items.filter(item => item.userWorkspaceId ||
    (!hidden.has(item.id) && !(item.folderId && hidden.has(item.folderId))));
};

export const visibilityChanges = (original: MenuItem[], draft: MenuItem[]) => {
  const selected = (items: MenuItem[]) => new Set(items
    .filter(item => !item.userWorkspaceId && item.adminOnly)
    .map(item => item.id));
  const before = selected(original);
  const after = selected(draft);
  return {
    restrict: [...after].filter(id => !before.has(id)),
    release: [...before].filter(id => !after.has(id)),
  };
};
