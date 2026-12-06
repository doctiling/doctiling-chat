// @doctiling/chat — the tenant chat as a React package the studio compiles in.
// `.`: the client app. `./pwa`: manifest, service-worker source and offline
// page (pure, for the host's route handlers). `./public/*`: icons.
export { ChatApp, type ChatAppProps } from './ChatApp';
export type { Language } from './i18n';
export type { RenderCode } from './lib/render-code';
export type { ChatEditorProps, RenderEditor } from './lib/render-editor';
