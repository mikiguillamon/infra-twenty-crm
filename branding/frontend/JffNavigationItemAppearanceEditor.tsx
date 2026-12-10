import { useState, type ReactNode } from 'react';
import { styled } from '@linaria/react';
import { themeCssVariables } from 'twenty-ui/theme';
import { getNavigationMenuItemLabel } from '@/navigation-menu-item/display/utils/getNavigationMenuItemLabel';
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

const LabelButton = styled.button`
  background: transparent;
  border: 0;
  color: inherit;
  cursor: text;
  font: inherit;
  overflow: hidden;
  padding: 0;
  text-align: start;
  text-overflow: ellipsis;
  white-space: nowrap;
  width: 100%;
  &:focus-visible { outline: 2px solid ${themeCssVariables.color.blue}; }
`;
const LabelInput = styled.input`
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: 4px;
  box-sizing: border-box;
  color: inherit;
  font: inherit;
  min-width: 0;
  padding: 4px;
  width: 100%;
  &:focus-visible { outline: 2px solid ${themeCssVariables.color.blue}; }
`;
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
  const label = getNavigationMenuItemLabel(item, objects, views);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const finishRename = (value: string) => {
    const next = value.trim();
    if (next && next !== label) void updateItem(item.id, {name: next});
    setRenaming(false);
  };
  return (
    <NavigationDrawerItemEditingContext.Provider value={{
      isSelected: false,
      label: isLink ? <LabelButton type="button" onMouseDown={event => event.stopPropagation()} onClick={event => {event.stopPropagation(); onEditLink();}}>{label || t`Link`}</LabelButton> : renaming ? (
        <LabelInput
          aria-label={t`Menu item name`}
          autoFocus
          maxLength={120}
          value={name}
          onFocus={event => event.currentTarget.select()}
          onMouseDown={event => event.stopPropagation()}
          onClick={event => event.stopPropagation()}
          onChange={event => setName(event.target.value)}
          onBlur={event => finishRename(event.currentTarget.value)}
          onKeyDown={event => {
            event.stopPropagation();
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter') { event.preventDefault(); finishRename(name); }
            if (event.key === 'Escape') { event.preventDefault(); setRenaming(false); }
          }}
        />
      ) : (
        <LabelButton type="button" aria-label={t`Rename menu item`} title={t`Rename menu item`} onMouseDown={event => event.stopPropagation()} onClick={event => {event.stopPropagation(); setName(label); setRenaming(true);}}>
          {label || t`Menu item`}
        </LabelButton>
      ),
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
