import { gql } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import { styled } from '@linaria/react';
import { useEffect, useRef, useState } from 'react';
import { currentWorkspaceState } from '@/auth/states/currentWorkspaceState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { WorkspaceLogoUploader } from '@/settings/workspace/components/WorkspaceLogoUploader';
import { StyledAuthContent } from '@/auth/components/StyledAuthContent';
import { WorkspaceLoginFrame, WorkspaceLoginSubtitle } from '@/auth/sign-in-up/components/WorkspaceLoginFrame';
import { WorkspaceLoginLogo } from '@/auth/sign-in-up/components/WorkspaceLoginLogo';
import { DEFAULT_WORKSPACE_BRANDING, parseBrandingDocument, type WorkspaceBrandingConfig } from '@/auth/sign-in-up/components/WorkspaceBrandingConfig';
import { rememberMobileNavigation } from '@/auth/sign-in-up/components/useWorkspaceBranding';
import { Section } from 'twenty-ui/components/layout';
import { JffMobileNavigation } from '@/navigation/components/JffMobileNavigation';
import { themeCssVariables } from 'twenty-ui/theme';

const GET = gql`query JffWorkspaceBranding { getWorkspaceBranding }`;
const SAVE = gql`mutation JffSaveBranding($workspaceId: String!, $document: String!, $png: String) {
  updateWorkspaceBranding(workspaceId: $workspaceId, document: $document, png: $png)
}`;
const RESET = gql`mutation JffResetBranding($workspaceId: String!) { resetWorkspaceBranding(workspaceId: $workspaceId) }`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
  gap: 16px;
  min-width: 0;
`;
const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-weight: 500;
  & input:not([type='checkbox']), & select, & textarea {
    box-sizing: border-box;
    min-width: 0;
    width: 100%;
    padding: 8px;
    color: ${themeCssVariables.font.color.primary};
    background: ${themeCssVariables.background.primary};
    border: 1px solid ${themeCssVariables.border.color.medium};
    border-radius: 6px;
    font: inherit;
  }
  & textarea { min-height: 65px; resize: vertical; }
  & input[type='color'] { min-height: 36px; }
  & input:focus-visible, & select:focus-visible, & textarea:focus-visible {
    outline: 2px solid currentColor; outline-offset: 2px;
  }
`;
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
`;
const Action = styled.button`
  background: ${themeCssVariables.background.primary};
  color: ${themeCssVariables.font.color.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: 6px;
  padding: 8px 12px;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
  &:disabled { opacity: 0.5; cursor: default; }
  &:focus-visible, &[aria-pressed='true'] { outline: 2px solid currentColor; outline-offset: 2px; }
  &[data-primary='true'] {
    background: ${themeCssVariables.font.color.primary};
    color: ${themeCssVariables.background.primary};
  }
`;
const Preview = styled.div`
  min-width: 0;
  width: 100%;
  min-height: 460px;
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: 10px;
  background: ${themeCssVariables.background.secondary};
  overflow: hidden;
  display: flex;
  justify-content: center;
  &[data-mobile='true'] { max-width: 375px; margin: auto; }
`;
const PreviewFields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(100%, 270px);
  margin-top: 20px;
  pointer-events: none;
  & > div {
    padding: 11px;
    border-radius: 6px;
    border: 1px solid ${themeCssVariables.border.color.medium};
    color: ${themeCssVariables.font.color.secondary};
    background: ${themeCssVariables.background.primary};
  }
  & > div:last-child {
    text-align: center;
    color: var(--jff-accent-foreground, ${themeCssVariables.background.primary});
    background: var(--jff-accent, ${themeCssVariables.font.color.primary});
  }
`;
const Status = styled.p`
  margin: 0;
  color: ${themeCssVariables.font.color.secondary};
  overflow-wrap: anywhere;
`;

const decode = (document: string): WorkspaceBrandingConfig => {
  const parsed = parseBrandingDocument(JSON.parse(document));
  if (parsed === null) throw new Error('Invalid branding response');
  return { ...DEFAULT_WORKSPACE_BRANDING, ...parsed };
};

const convertImage = async (file: File): Promise<string> => {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Select a PNG, JPEG or WebP under 10 MB.');
  }
  const image = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1600 / image.width, 1600 / image.height, Math.sqrt(1920000 / (image.width * image.height)));
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing unavailable');
    for (let attempt = 0; attempt < 5; attempt++) {
      const scale = ratio * 0.8 ** attempt;
      canvas.width = Math.max(1, Math.floor(image.width * scale));
      canvas.height = Math.max(1, Math.floor(image.height * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL('image/png').split(',')[1];
      if (encoded && encoded.length <= Math.ceil(2 * 1024 * 1024 / 3) * 4) return encoded;
    }
    throw new Error('Image exceeds the 2 MB processed limit.');
  } finally { image.close(); }
};

const Editor = ({ workspaceId }: { workspaceId: string }) => {
  const client = useApolloClient();
  const workspace = useAtomStateValue(currentWorkspaceState);
  const [saved, setSaved] = useState<WorkspaceBrandingConfig | null>(null);
  const [draft, setDraft] = useState<WorkspaceBrandingConfig>({ ...DEFAULT_WORKSPACE_BRANDING });
  const [png, setPng] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [mobile, setMobile] = useState(false);
  const [reload, setReload] = useState(0);
  const inFlight = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void client.query<{getWorkspaceBranding: string}>({ query: GET, fetchPolicy: 'no-cache' })
      .then(({data}) => {
        if (!data?.getWorkspaceBranding) throw new Error('Missing configuration');
        if (active) {
          const value = decode(data.getWorkspaceBranding);
          setSaved(value); setDraft(value); setPng(null);
        }
      })
      .catch(() => { if (active) setError('No se ha podido cargar la personalización.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [client, workspaceId, reload]);

  const change = <K extends keyof WorkspaceBrandingConfig,>(key: K, value: WorkspaceBrandingConfig[K]) => {
    setDraft(previous => ({...previous, [key]: value}));
    setMessage('');
  };
  const dirty = saved !== null && (JSON.stringify(saved) !== JSON.stringify(draft) || png !== null);
  const valid = parseBrandingDocument({schemaVersion: 1, ...draft}) !== null;
  const previewConfig = { ...draft, ...(png ? {backgroundImage: 'data:image/png;base64,' + png} : {}) };
  const run = async (reset: boolean) => {
    if (inFlight.current || !saved || (!reset && !valid)) return;
    if (reset && !window.confirm('¿Restaurar los valores predeterminados del workspace?')) return;
    inFlight.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const response = reset
        ? await client.mutate<{resetWorkspaceBranding: string}>({mutation: RESET, variables: {workspaceId}})
        : await client.mutate<{updateWorkspaceBranding: string}>({
            mutation: SAVE,
            variables: {workspaceId, document: JSON.stringify({schemaVersion: 1, ...draft}), png},
          });
      const data = response.data as {resetWorkspaceBranding?: string; updateWorkspaceBranding?: string} | undefined;
      const raw = reset ? data?.resetWorkspaceBranding : data?.updateWorkspaceBranding;
      if (!raw) throw new Error('Missing configuration');
      const value = decode(raw);
      rememberMobileNavigation(workspaceId, value);
      setSaved(value); setDraft(value); setPng(null);
      setMessage(reset ? 'Configuración restaurada.' : 'Personalización publicada.');
    } catch { setError('No se han podido publicar los cambios. Se conserva tu borrador.'); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const upload = async (file: File) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(''); setMessage('');
    try { setPng(await convertImage(file)); }
    catch { setError('No se ha podido procesar la imagen. Selecciona un PNG, JPEG o WebP de menos de 10 MB.'); }
    finally { inFlight.current = false; setBusy(false); }
  };
  if (loading) return <Status role="status">Cargando personalización…</Status>;
  if (!saved) return <><Status role="alert">{error}</Status><Action type="button" onClick={() => setReload(x => x + 1)}>Reintentar</Action></>;
  return <>
    <Section.Root>
      <Section.Header title="Logotipo del workspace" description="Se utiliza el mismo logotipo en el CRM y en la pantalla de acceso." />
      <WorkspaceLogoUploader />
    </Section.Root>
    <Section.Root>
      <Section.Header title="Pantalla de acceso" description="Los cambios del diseño no se publican hasta que los guardes. La personalización publicada es pública. El logotipo se guarda por separado con el cargador nativo de Twenty." />
      <fieldset disabled={busy} style={{border: 0, margin: 0, padding: 0, minWidth: 0}}>
        <Actions>
          <label><input type="checkbox" checked={draft.enabled} onChange={event => change('enabled', event.target.checked)} /> Activar personalización</label>
          <label><input type="checkbox" checked={draft.showWorkspaceLogo} onChange={event => change('showWorkspaceLogo', event.target.checked)} /> Mostrar logotipo</label>
        </Actions>
        <FormGrid style={{marginTop: 16}}>
          {(['minimal', 'split', 'cover', 'corporate'] as const).map(layout => (
            <Action key={layout} type="button" aria-pressed={draft.layout === layout} onClick={() => change('layout', layout)}>
              <svg width="48" height="28" viewBox="0 0 48 28" aria-hidden="true" style={{display:'block',margin:'0 auto 6px'}}>
                <rect x="1" y="1" width="46" height="26" rx="3" fill="none" stroke="currentColor" />
                {(layout === 'split' || layout === 'corporate') && <rect x="2" y="2" width="21" height="24" rx="2" fill="currentColor" opacity=".25" />}
                {layout === 'cover' && <rect x="2" y="2" width="44" height="24" rx="2" fill="currentColor" opacity=".18" />}
                <rect x={layout === 'split' || layout === 'corporate' ? 28 : 17} y="7" width="10" height="5" rx="1" fill="currentColor" />
                <rect x={layout === 'split' || layout === 'corporate' ? 26 : 15} y="15" width="14" height="3" rx="1" fill="currentColor" opacity=".45" />
              </svg>
              {layout === 'minimal' ? 'Minimal' : layout === 'split' ? 'Dividido' : layout === 'cover' ? 'Portada' : 'Corporativo'}
            </Action>
          ))}
        </FormGrid>
        <FormGrid style={{marginTop: 16}}>
          <Field>Tema<select value={draft.theme} onChange={event => change('theme', event.target.value as WorkspaceBrandingConfig['theme'])}>
            <option value="system">Automático</option><option value="light">Claro</option><option value="dark">Oscuro</option>
          </select></Field>
          <Field>Color corporativo<input type="color" value={draft.accentColor ?? '#263238'} onChange={event => change('accentColor', event.target.value)} />
            <Action type="button" onClick={() => change('accentColor', null)}>Color predeterminado</Action></Field>
          <Field>Ancho del logotipo ({draft.logoWidth}px)<input type="range" min="96" max="320" value={draft.logoWidth} onChange={event => change('logoWidth', Number(event.target.value))} /></Field>
          <Field>Alto del logotipo ({draft.logoHeight}px)<input type="range" min="48" max="160" value={draft.logoHeight} onChange={event => change('logoHeight', Number(event.target.value))} /></Field>
          <Field>Título de bienvenida<input maxLength={100} value={draft.title ?? ''} onChange={event => change('title', event.target.value || null)} /></Field>
          <Field>Título del panel<input maxLength={100} value={draft.panelTitle ?? ''} onChange={event => change('panelTitle', event.target.value || null)} /></Field>
          <Field>Subtítulo de bienvenida<textarea maxLength={300} value={draft.subtitle ?? ''} onChange={event => change('subtitle', event.target.value || null)} /></Field>
          <Field>Subtítulo del panel<textarea maxLength={300} value={draft.panelSubtitle ?? ''} onChange={event => change('panelSubtitle', event.target.value || null)} /></Field>
          <Field>Imagen de fondo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file);}} /></Field>
          <Actions><Action type="button" onClick={() => {setPng(null); change('backgroundImage', null);}} disabled={!draft.backgroundImage && !png}>Eliminar fondo</Action></Actions>
        </FormGrid>
      </fieldset>
    </Section.Root>
    <Section.Root>
      <Section.Header title="Navegación móvil" description="Modifica el inicio del workspace en smartphones. El menú de escritorio no cambia." />
      <FormGrid>
        <Field>Diseño<select disabled={busy} value={draft.mobileNavigation} onChange={event => change('mobileNavigation', event.target.value as WorkspaceBrandingConfig['mobileNavigation'])}><option value="list">Listado clásico</option><option value="cards">Tarjetas</option></select></Field>
        {draft.mobileNavigation === 'cards' && <>
          <Field>Columnas<select disabled={busy} value={draft.mobileColumns} onChange={event => change('mobileColumns', Number(event.target.value) as 2 | 3)}><option value="2">Dos</option><option value="3">Tres</option></select></Field>
          <Field>Tamaño<select disabled={busy} value={draft.mobileCardSize} onChange={event => change('mobileCardSize', event.target.value as WorkspaceBrandingConfig['mobileCardSize'])}><option value="small">Compacto</option><option value="medium">Mediano</option><option value="large">Grande</option></select></Field>
          <Field>Estilo<select disabled={busy} value={draft.mobileCardStyle} onChange={event => change('mobileCardStyle', event.target.value as WorkspaceBrandingConfig['mobileCardStyle'])}><option value="neutral">Neutro</option><option value="soft">Iconos con fondo de color</option><option value="colored">Tarjetas de color</option></select></Field>
        </>}
      </FormGrid>
      {draft.mobileNavigation === 'cards' && (
        <Preview data-mobile="true" style={{minHeight: 0, display: 'block', padding: 12, boxSizing: 'border-box'}}>
          <JffMobileNavigation config={draft} preview />
        </Preview>
      )}
    </Section.Root>
    <Section.Root>
      <Section.Header title="Vista previa" description="Los controles de autenticación son ilustrativos y no envían credenciales." />
      <Actions>
        <Action type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>Escritorio</Action>
        <Action type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>Móvil</Action>
      </Actions>
      <Preview data-mobile={mobile ? 'true' : 'false'}>
        <WorkspaceLoginFrame active config={previewConfig} workspaceName={workspace?.displayName} previewViewport={mobile ? 'mobile' : 'desktop'}>
          <StyledAuthContent>
            {draft.enabled && draft.showWorkspaceLogo && <WorkspaceLoginLogo logo={workspace?.logo} name={workspace?.displayName} width={draft.logoWidth} height={draft.logoHeight} onClick={() => undefined} />}
            <h2 style={{textAlign:'center',overflowWrap:'anywhere'}}>{draft.enabled && draft.title ? draft.title : 'Bienvenido'}</h2>
            {draft.enabled && draft.subtitle && <WorkspaceLoginSubtitle>{draft.subtitle}</WorkspaceLoginSubtitle>}
            <PreviewFields aria-hidden="true"><div>Correo electrónico</div><div>Continuar</div></PreviewFields>
            {!draft.enabled && <Status>Se utilizará la pantalla de acceso nativa de Twenty.</Status>}
          </StyledAuthContent>
        </WorkspaceLoginFrame>
      </Preview>
    </Section.Root>
    <Actions>
      <Action type="button" data-primary="true" disabled={busy || !dirty || !valid} onClick={() => void run(false)}>{busy ? 'Procesando…' : 'Publicar cambios'}</Action>
      <Action type="button" disabled={busy || !dirty} onClick={() => {setDraft(saved);setPng(null);setMessage('');setError('');}}>Descartar cambios</Action>
      <Action type="button" disabled={busy} onClick={() => void run(true)}>Restaurar valores</Action>
    </Actions>
    {!valid && <Status role="alert">Revisa los valores antes de publicar.</Status>}
    {error && <Status role="alert">{error}</Status>}
    {message && <Status role="status">{message}</Status>}
  </>;
};

export const SettingsWorkspaceBranding = () => {
  const workspace = useAtomStateValue(currentWorkspaceState);
  return <SettingsPageLayout title="Personalización" links={[{children: 'Workspace'}, {children: 'Personalización'}]}>
    <SettingsPageContainer>
      {workspace?.id ? <Editor key={workspace.id} workspaceId={workspace.id} /> : <Status role="status">Cargando workspace…</Status>}
    </SettingsPageContainer>
  </SettingsPageLayout>;
};
