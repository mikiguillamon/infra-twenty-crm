import { styled } from '@linaria/react';
import { type CSSProperties, type ReactNode } from 'react';
import { ThemeProvider, themeCssVariables, useThemeColorScheme } from 'twenty-ui/theme';
import {
  brandingForeground,
  brandingHover,
  type WorkspaceBrandingConfig,
} from '@/auth/sign-in-up/components/WorkspaceBrandingConfig';

type WorkspaceLoginFrameProps = {
  active: boolean;
  config: WorkspaceBrandingConfig;
  workspaceName?: string | null;
  children: ReactNode;
  previewViewport?: 'mobile' | 'desktop';
};

const StyledFrame = styled.div`
  align-items: stretch;
  background: ${themeCssVariables.background.secondary};
  box-sizing: border-box;
  display: grid;
  flex: 1 1 auto;
  grid-template-columns: minmax(0, 1fr);
  min-height: 100%;
  min-width: 0;
  width: 100%;

  &[data-layout='split'] {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  }

  &[data-layout='cover'] {
    align-items: center;
    background-color: var(--jff-panel, #263238);
    background-position: center;
    background-size: cover;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    padding: clamp(16px, 5vw, 56px);
  }

  &[data-layout='corporate'] {
    background: ${themeCssVariables.background.primary};
    border: 1px solid ${themeCssVariables.border.color.medium};
    border-radius: 24px;
    box-shadow: ${themeCssVariables.boxShadow.light};
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    margin: auto;
    min-height: min(640px, 100%);
    overflow: hidden;
    width: min(1120px, calc(100% - 32px));
  }

  &[data-preview='mobile'][data-layout='split'], &[data-preview='mobile'][data-layout='corporate'] {
    grid-template-columns: minmax(0, 1fr);
    border-radius: 16px;
    min-height: auto;
  }

  @media (max-width: 780px) {
    &:not([data-preview='desktop'])[data-layout='split'], &:not([data-preview='desktop'])[data-layout='corporate'] {
      grid-template-columns: minmax(0, 1fr);
    }

    &[data-layout='corporate'] {
      border-radius: 16px;
      min-height: auto;
    }
  }

  &[data-brand-accent='true'] form button[type='submit'][data-color='neutral'][data-variant='solid'] {
    --tw-button-background: var(--jff-accent);
    --tw-button-border: var(--jff-accent);
    --tw-button-color: var(--jff-accent-foreground);
    --tw-button-hover: var(--jff-accent-hover);
    --tw-button-active: var(--jff-accent-hover);
  }
`;

const StyledBody = styled.div`
  box-sizing: border-box;
  display: flex;
  min-height: 0;
  min-width: 0;
  width: 100%;

  > * {
    box-sizing: border-box;
    min-width: 0;
  }

  [data-layout='cover'] > & {
    background: ${themeCssVariables.background.primary};
    border-radius: 20px;
    box-shadow: 0 12px 48px rgb(0 0 0 / 18%);
    max-width: 560px;
    min-height: 440px;
  }

  [data-layout='split'] > &, [data-layout='corporate'] > & {
    background: ${themeCssVariables.background.primary};
  }

  @media (max-width: 480px) {
    > * {
      padding-left: 20px;
      padding-right: 20px;
    }
  }
`;

const StyledPanel = styled.aside`
  background: var(--jff-panel, #263238);
  box-sizing: border-box;
  color: var(--jff-panel-foreground, #ffffff);
  display: none;
  flex-direction: column;
  justify-content: flex-end;
  min-width: 0;
  overflow: hidden;

  [data-layout='split'] > &, [data-layout='corporate'] > & {
    display: flex;
  }

  [data-preview='mobile'] > & { display: none; }

  @media (max-width: 780px) {
    [data-layout='split']:not([data-preview='desktop']) > &, [data-layout='corporate']:not([data-preview='desktop']) > & {
      display: none;
    }
  }
`;

const StyledArtwork = styled.div`
  flex: 1 1 auto;
  min-height: 160px;
  position: relative;
  overflow: hidden;

  &::before {
    border: 1px solid currentColor;
    border-radius: 50%;
    content: '';
    height: 420px;
    opacity: 0.15;
    position: absolute;
    right: -80px;
    top: -110px;
    width: 420px;
  }

  &::after {
    border: 1px solid currentColor;
    border-radius: 50%;
    content: '';
    height: 300px;
    opacity: 0.12;
    position: absolute;
    right: -20px;
    top: -50px;
    width: 300px;
  }
`;

const StyledImage = styled.img`
  height: 100%;
  inset: 0;
  object-fit: cover;
  position: absolute;
  width: 100%;
`;

const StyledPanelCopy = styled.div`
  overflow-wrap: anywhere;
  padding: clamp(32px, 5vw, 72px);
`;

const StyledPanelTitle = styled.div`
  font-size: clamp(24px, 3vw, 44px);
  font-weight: 600;
  letter-spacing: -0.035em;
  line-height: 1.12;
`;

const StyledPanelSubtitle = styled.p`
  font-size: 15px;
  line-height: 1.6;
  margin: 20px 0 0;
  white-space: pre-line;
`;

export const WorkspaceLoginSubtitle = styled.p`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.md};
  line-height: 1.5;
  margin: 0 auto;
  max-width: 420px;
  overflow-wrap: anywhere;
  text-align: center;
  white-space: pre-line;
`;

// The form and its React state remain in the same subtree when the asynchronous
// config arrives. All appearance changes are scoped to this login surface.
export const WorkspaceLoginFrame = ({
  active,
  config,
  workspaceName,
  children,
  previewViewport,
}: WorkspaceLoginFrameProps) => {
  const currentScheme = useThemeColorScheme();

  if (!active) return children;

  const effective = config.enabled;
  const layout = effective ? config.layout : 'minimal';
  const scheme = effective && config.theme !== 'system' ? config.theme : currentScheme;
  const accent = effective ? config.accentColor : null;
  const panel = accent ?? '#263238';
  const panelTitle = effective ? config.panelTitle ?? workspaceName : null;
  const image = effective ? config.backgroundImage : null;
  const styles = {
    '--jff-panel': panel,
    '--jff-panel-foreground': brandingForeground(panel),
    ...(accent ? {
      '--jff-accent': accent,
      '--jff-accent-foreground': brandingForeground(accent),
      '--jff-accent-hover': brandingHover(accent),
    } : {}),
    ...(layout === 'cover' && image ? {
      backgroundImage: 'url("' + image + '")',
    } : {}),
  } as CSSProperties;

  return (
    <ThemeProvider applyToRoot={false} colorScheme={scheme}>
      <StyledFrame
        data-jff-branding-frame="true"
        data-layout={layout}
        data-preview={previewViewport}
        data-brand-accent={accent ? 'true' : 'false'}
        style={styles}
      >
        <StyledPanel>
          <StyledArtwork aria-hidden="true">
            {(layout === 'split' || layout === 'corporate') && image ? (
              <StyledImage src={image} alt="" referrerPolicy="no-referrer" />
            ) : null}
          </StyledArtwork>
          <StyledPanelCopy>
            {panelTitle ? <StyledPanelTitle>{panelTitle}</StyledPanelTitle> : null}
            {effective && config.panelSubtitle ? (
              <StyledPanelSubtitle>{config.panelSubtitle}</StyledPanelSubtitle>
            ) : null}
          </StyledPanelCopy>
        </StyledPanel>
        <StyledBody>{children}</StyledBody>
      </StyledFrame>
    </ThemeProvider>
  );
};
