import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useMemo, useState, type CSSProperties } from 'react';
import { NavigationMenuItemType } from 'twenty-shared/types';
import { isSafeInternalPath } from 'twenty-shared/utils';
import { getIconTileColorShades } from 'twenty-ui/components/data-display';
import { useIcons, IconChevronLeft } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme';
import { type NavigationMenuItem } from '~/generated-metadata/graphql';
import { type WorkspaceBrandingConfig } from '@/auth/sign-in-up/components/WorkspaceBrandingConfig';
import { FOLDER_ICON_DEFAULT } from '@/navigation-menu-item/common/constants/FolderIconDefault';
import { lastClickedNavigationMenuItemIdState } from '@/navigation-menu-item/common/states/lastClickedNavigationMenuItemIdState';
import { useNavigateToNavigationMenuItemLink } from '@/navigation-menu-item/common/hooks/useNavigateToNavigationMenuItemLink';
import { getNavigationMenuItemColor } from '@/navigation-menu-item/common/utils/getNavigationMenuItemColor';
import { NavigationMenuItemIcon } from '@/navigation-menu-item/display/components/NavigationMenuItemIcon';
import { useNavigationMenuItemSectionItems } from '@/navigation-menu-item/display/hooks/useNavigationMenuItemSectionItems';
import { useReadableNavigationMenuItems } from '@/navigation-menu-item/display/hooks/useReadableNavigationMenuItems';
import { useSortedNavigationMenuItems } from '@/navigation-menu-item/display/hooks/useSortedNavigationMenuItems';
import { getObjectMetadataForNavigationMenuItem } from '@/navigation-menu-item/display/object/utils/getObjectMetadataForNavigationMenuItem';
import { getNavigationMenuItemComputedLink } from '@/navigation-menu-item/display/utils/getNavigationMenuItemComputedLink';
import { getNavigationMenuItemLabel } from '@/navigation-menu-item/display/utils/getNavigationMenuItemLabel';
import { NavigationDrawerOpenedSection } from '@/navigation-menu-item/display/sections/components/NavigationDrawerOpenedSection';
import { MainNavigationDrawerNavigationContent } from '@/navigation/components/MainNavigationDrawerNavigationContent';
import { lastVisitedViewPerObjectMetadataItemState } from '@/navigation/states/lastVisitedViewPerObjectMetadataItemState';
import { objectMetadataItemsSelector } from '@/object-metadata/states/objectMetadataItemsSelector';
import { ColoredIcon } from '@/ui/icon/components/ColoredIcon';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useSetAtomState } from '@/ui/utilities/state/jotai/hooks/useSetAtomState';
import { viewsSelector } from '@/views/states/selectors/viewsSelector';

const Surface = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
  padding-bottom: 12px;
  container-type: inline-size;
`;
const Heading = styled.h2`
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  color: ${themeCssVariables.font.color.secondary};
  margin: 0 0 10px;
`;
const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(var(--jff-columns, 2), minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
  @container (max-width: 300px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;
const Tile = styled.button`
  align-items: flex-start;
  background: ${themeCssVariables.background.secondary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: 18px;
  box-sizing: border-box;
  color: ${themeCssVariables.font.color.primary};
  cursor: pointer;
  display: flex;
  flex-direction: column;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  gap: 12px;
  justify-content: space-between;
  min-height: var(--jff-card-height, 120px);
  min-width: 0;
  padding: 14px;
  text-align: left;
  width: 100%;
  -webkit-tap-highlight-color: transparent;

  &[data-style='colored'] {
    background: var(--jff-tile-background);
    border-color: var(--jff-tile-border);
  }
  &[data-preview='true'] { cursor: default; }
  &:focus-visible { outline: 2px solid ${themeCssVariables.color.blue}; outline-offset: 2px; }
  &:disabled { cursor: default; opacity: 0.6; }
  @media (prefers-reduced-motion: no-preference) {
    transition: transform 120ms ease, background-color 120ms ease;
    &:active:not(:disabled):not([data-preview='true']) { transform: scale(0.98); }
  }
`;
const Label = styled.span`
  line-height: 1.35;
  overflow-wrap: anywhere;
  white-space: normal;
  width: 100%;
`;
const IconTile = styled.span`
  align-items: center;
  background: var(--jff-tile-background);
  border-radius: 10px;
  display: inline-flex;
  flex-shrink: 0;
  height: 38px;
  justify-content: center;
  width: 38px;
  & svg { height: 24px; width: 24px; }
  [data-style='neutral'] > &, [data-style='colored'] > & { background: transparent; }
`;
const TextButton = styled.button`
  background: transparent;
  border: 0;
  border-radius: 6px;
  color: ${themeCssVariables.font.color.secondary};
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  font: inherit;
  min-height: 44px;
  text-align: left;
  &:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
`;
const isWebLink = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch { return false; }
};
const splitItems = (items: NavigationMenuItem[]) => {
  const topLevelItems: NavigationMenuItem[] = [];
  const folderChildrenById = new Map<string, NavigationMenuItem[]>();
  for (const item of items) {
    if (!item.folderId) {
      topLevelItems.push(item);
      continue;
    }
    const children = folderChildrenById.get(item.folderId);
    if (children) children.push(item);
    else folderChildrenById.set(item.folderId, [item]);
  }
  return { topLevelItems, folderChildrenById };
};

export const JffMobileNavigation = ({config, preview = false}: {config: WorkspaceBrandingConfig; preview?: boolean}) => {
  const { t } = useLingui();
  const objects = useAtomStateValue(objectMetadataItemsSelector);
  const views = useAtomStateValue(viewsSelector);
  const lastVisitedViewPerObjectMetadataItem = useAtomStateValue(lastVisitedViewPerObjectMetadataItemState);
  const setLastClickedNavigationMenuItemId = useSetAtomState(lastClickedNavigationMenuItemIdState);
  const {navigateToNavigationMenuItemLink} = useNavigateToNavigationMenuItemLink();
  const {getIcon} = useIcons();
  const workspaceItems = useNavigationMenuItemSectionItems();
  const {navigationMenuItemsSorted} = useSortedNavigationMenuItems();
  const workspaceGroups = useMemo(() => splitItems(workspaceItems), [workspaceItems]);
  const favoriteGroups = useMemo(() => splitItems(navigationMenuItemsSorted), [navigationMenuItemsSorted]);
  const workspace = useReadableNavigationMenuItems(workspaceGroups);
  const favorites = useReadableNavigationMenuItems(favoriteGroups);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [manageFavorites, setManageFavorites] = useState(false);
  const folder = [...workspace.filteredTopLevelItems, ...favorites.filteredTopLevelItems].find(item => item.id === folderId && item.type === NavigationMenuItemType.FOLDER);
  const children = folder ? (workspace.filteredFolderChildrenById.get(folder.id) ?? favorites.filteredFolderChildrenById.get(folder.id) ?? []) : [];
  const styles = {
    '--jff-columns': config.mobileColumns,
    '--jff-card-height': config.mobileCardSize === 'small' ? '84px' : config.mobileCardSize === 'medium' ? '104px' : '124px',
  } as CSSProperties;
  const renderGrid = (items: NavigationMenuItem[]) => <Grid style={styles}>
    {items.map(item => {
      const isFolder = item.type === NavigationMenuItemType.FOLDER;
      const object = getObjectMetadataForNavigationMenuItem(item, objects, views);
      const color = getNavigationMenuItemColor(item, object ?? undefined);
      const shades = getIconTileColorShades(color);
      const tileStyle = {'--jff-tile-background': shades.backgroundColor, '--jff-tile-border': shades.borderColor} as CSSProperties;
      const label = getNavigationMenuItemLabel(item, objects, views);
      const computedLink = isFolder ? '' : getNavigationMenuItemComputedLink({item, objectMetadataItems: objects, views, lastVisitedViewPerObjectMetadataItem});
      const validLink = !isFolder && (isSafeInternalPath(computedLink) || isWebLink(computedLink));
      return <Tile key={item.id} type="button" data-style={config.mobileCardStyle} data-preview={preview ? 'true' : undefined}
        style={tileStyle} disabled={!isFolder && !validLink}
        onClick={() => {
          if (preview) return;
          if (isFolder) { setFolderId(item.id); return; }
          if (!validLink) return;
          setLastClickedNavigationMenuItemId(item.id);
          navigateToNavigationMenuItemLink(computedLink);
        }}>
        <Label>{label}</Label>
        <IconTile aria-hidden="true">
          {isFolder ? <ColoredIcon Icon={getIcon(item.icon ?? FOLDER_ICON_DEFAULT)} color={color} size={24} /> : <NavigationMenuItemIcon navigationMenuItem={item} />}
        </IconTile>
      </Tile>;
    })}
  </Grid>;
  if (manageFavorites && !preview) return <Surface>
    <TextButton type="button" onClick={() => setManageFavorites(false)}><IconChevronLeft />{t`Back to cards`}</TextButton>
    <MainNavigationDrawerNavigationContent />
  </Surface>;
  if (folder && !preview) return <Surface>
    <TextButton type="button" onClick={() => setFolderId(null)}><IconChevronLeft />{getNavigationMenuItemLabel(folder, objects, views)}</TextButton>
    {renderGrid(children)}
  </Surface>;
  return <Surface data-jff-mobile-navigation="true">
    {!preview && <NavigationDrawerOpenedSection />}
    {!preview && favorites.filteredTopLevelItems.length > 0 && <section>
      <Heading>{t`Favorites`}</Heading>
      {renderGrid(favorites.filteredTopLevelItems)}
    </section>}
    <section>
      <Heading>{t`Workspace`}</Heading>
      {renderGrid(workspace.filteredTopLevelItems)}
    </section>
    {!preview && <TextButton type="button" onClick={() => setManageFavorites(true)}>{t`Manage favorites`}</TextButton>}
  </Surface>;
};
