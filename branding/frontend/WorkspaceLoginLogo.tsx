import { useState } from 'react';
import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { getImageAbsoluteURI } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme';
import { REACT_APP_SERVER_BASE_URL } from '~/config';

type WorkspaceLoginLogoProps = {
  logo?: string | null;
  name?: string | null;
  onClick: () => void;
  width?: number;
  height?: number;
};

const StyledSlot = styled.div`
  align-items: center;
  display: flex;
  height: 96px;
  justify-content: center;
  margin-bottom: ${themeCssVariables.spacing[4]};
  margin-top: ${themeCssVariables.spacing[4]};
  max-width: 70vw;
  width: 180px;
`;

const StyledButton = styled.button`
  align-items: center;
  background: none;
  border: 0;
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.primary};
  cursor: pointer;
  display: flex;
  height: 100%;
  justify-content: center;
  padding: 0;
  width: 100%;

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 4px;
  }
`;

const StyledImage = styled.img`
  display: block;
  height: 100%;
  object-fit: contain;
  width: 100%;
`;

const StyledInitials = styled.span`
  align-items: center;
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  display: flex;
  font-size: 30px;
  font-weight: 600;
  height: min(80px, 100%);
  justify-content: center;
  width: min(80px, 100%);
`;

// Use Twenty's already-public, domain-resolved workspace data. No additional
// requests, credentials, tenant lookup, or changes to auth state are needed.
export const WorkspaceLoginLogo = ({
  logo,
  name,
  onClick,
  width = 180,
  height = 96,
}: WorkspaceLoginLogoProps) => {
  const { t } = useLingui();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const displayName = name?.trim() || '';
  const src = logo?.trim()
    ? getImageAbsoluteURI({
        imageUrl: logo.trim(),
        baseUrl: REACT_APP_SERVER_BASE_URL,
      })
    : null;
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();

  const hasImage = src !== null && src !== failedSrc;

  return (
    <StyledSlot data-jff-workspace-logo="true" style={{ width, height }}>
      {hasImage || initials ? (
        <StyledButton
          type="button"
          aria-label={t`Back to sign in`}
          onClick={onClick}
        >
          {hasImage ? (
            <StyledImage
              src={src}
              alt={displayName}
              onError={() => setFailedSrc(src)}
            />
          ) : (
            <StyledInitials aria-hidden="true">{initials}</StyledInitials>
          )}
        </StyledButton>
      ) : null}
    </StyledSlot>
  );
};
