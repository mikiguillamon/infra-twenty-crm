import { type ReactNode } from 'react';
import { useLingui } from '@lingui/react/macro';
import { NavigationMenuItemType } from 'twenty-shared/types';
import { IconPicker } from '@/ui/input/components/IconPicker';
import { NavigationMenuItemIcon } from '@/navigation-menu-item/display/components/NavigationMenuItemIcon';
import { getNavigationMenuItemColor } from '@/navigation-menu-item/common/utils/getNavigationMenuItemColor';
import { useNavigationMenuItemEditController } from '@/navigation-menu-item/edit/hooks/useNavigationMenuItemEditController';
import { NavigationDrawerItemEditingContext } from '@/ui/navigation/navigation-drawer/contexts/NavigationDrawerItemEditingContext';
import { objectMetadataItemsSelector } from '@/object-metadata/states/objectMetadataItemsSelector';
import { viewsSelector } from '@/views/states/selectors/viewsSelector';
import { getObjectMetadataForNavigationMenuItem } from '@/navigation-menu-item/display/object/utils/getObjectMetadataForNavigationMenuItem';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { type NavigationMenuItem } from '~/generated-metadata/graphql';

export const JffNavigationItemAppearanceEditor = ({item, children, onEditLink}: {
  item: NavigationMenuItem;
  children: ReactNode;
  onEditLink: () => void;
}) => {
  const { t } = useLingui();
  const { updateItem } = useNavigationMenuItemEditController('workspace');
  const objects = useAtomStateValue(objectMetadataItemsSelector);
  const views = useAtomStateValue(viewsSelector);
  const object = getObjectMetadataForNavigationMenuItem(item, objects, views);
  const originalIcon = item.type === NavigationMenuItemType.VIEW
    ? views.find(view => view.id === item.viewId)?.icon ?? object?.icon
    : object?.icon;
  const isLink = item.type === NavigationMenuItemType.LINK;
  return (
    <NavigationDrawerItemEditingContext.Provider value={{
      isSelected: false,
      label: isLink ? <button type="button" onMouseDown={event => event.stopPropagation()} onClick={event => {event.stopPropagation(); onEditLink();}}>{item.name ?? t`Link`}</button> : undefined,
      icon: <span style={{display:'flex', alignItems:'center', gap: 2}}>
        <IconPicker
          dropdownId={'navigation-item-' + item.id + '-color'}
          selectedIconKey={item.icon ?? originalIcon ?? undefined}
          iconColorPicker={{
            selectedColor: getNavigationMenuItemColor(item, object ?? undefined),
            onColorChange: color => void updateItem(item.id, {color}),
          }}
          onChange={({iconKey}) => void updateItem(item.id, {icon: iconKey})}
          clickableComponent={<button type="button" aria-label={t`Choose icon and color`} style={{display:'flex'}}><NavigationMenuItemIcon navigationMenuItem={item} /></button>}
        />
        {(item.icon != null || item.color != null) && <button type="button" title={t`Restore default appearance`} aria-label={t`Restore default appearance`} onMouseDown={event => event.stopPropagation()} onClick={event => {event.stopPropagation(); void updateItem(item.id, {icon:null,color:null});}}>↺</button>}
      </span>,
    }}>
      {children}
    </NavigationDrawerItemEditingContext.Provider>
  );
};
