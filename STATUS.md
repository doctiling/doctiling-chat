# STATUS — verified state (doctiling-chat)

Printed by the `SessionStart` hook. **Only what a command verified goes here**; what is assumed goes
under "Known debt". The harness self-test fails if the commit cited below is more than 25 commits
behind HEAD.

- **Last full gate:** 2026-12-26, branch `feat/native-look` (working tree, v0.35.0) — GREEN (`npm run gate`, 447 tests, 68 files)
- **Previous full gate:** 2026-12-24, branch `feat/report-answer` (working tree, v0.34.0) — GREEN (`npm run gate`, 427 tests, 66 files)
- **Previous full gate:** 2026-10-13, branch `feat/054-chat-create-documents` (working tree, v0.6.0)
- **Verdict:** GREEN (`npm run gate`, 9/9 signals, 50 s: harness self-test · docs link-check · convention lint · harness cost
  · link @doctiling/ui · white-label guard · lint · typecheck · tests — 142 tests, 24 files)

**Create and upload documents from the chat — doctiling-web spec 054 (v0.6.0, 2026-10-13)**: "New document" in the
composer and in Documents opens the studio's five methods (generate with AI, blank, table, graph, convert). Convert takes
up to 20 files, asks which sheets of a workbook to keep and lists the files that failed with their reason; generate shows
the stream's progress and the quota/credit reason. Every created document is unindexed until the person answers one
"Index now?" per operation; blank/table/graph offer the studio or a composer chip for the agent. Unindexed rows of the list
get "Index" for collaborators and above; collaborators and readers see "New document" disabled with the reason. Verified
in jsdom (`tests/components/new-document.test.tsx`, `tests/screens/Documents.create-index.test.tsx`, `tests/lib/api.test.ts`:
multipart upload without a forced JSON Content-Type).

- **Previous full gate:** 2026-10-12, branch `chore/harness-119695d` — GREEN (116 tests, 22 files)

**Port to agent-harness `119695d` (2026-10-12)**: generic files byte-identical to the upstream; the gate is `gate.signals`
in `.claude/harness.config.json`; `scripts/link-ui.mjs` replaces the shell script; `tracker` + `commitMsg` require an issue
or `no-issue:` on code commits; a `reuse` rule denies raw `fetch()` outside `src/lib/api.ts`. ADR:
`docs/decisions/0001-agent-harness.md`.

- **Previous full gate:** 2026-10-07, branch `feat/share-group-header` (working tree), sobre `5576a67` — GREEN
  (116 tests, 22 files)
- **Share, group-by-access and the untruncated list title verified in jsdom** (`Conversation.share.test.tsx`,
  `KnowledgeBases.test.tsx`): share sheet with name + conversation URL, clipboard fallback with notice,
  silent on cancel, error when both fail; groups in order manage → collaborate → read, empty ones hidden,
  choice kept in prefs. The title wrap at a real 320 px column is **not** verified in a browser.
- **Documents, `@` mentions and read-only verified in jsdom** (`tests/screens/Documents.test.tsx` TS-461,
  `tests/components/mentions.test.tsx` TS-462, `tests/screens/Conversation.readonly.test.tsx` TS-463, both
  viewports via `setViewport`): the list shows exactly what `GET …/documents` returns (private badge,
  not-indexed hint, filter, tap → reading view), one fetch per base shared with the picker; `@` opens the
  picker, filters, ↑↓/Enter/Esc, chips, `referencedDocumentIds` in the POST body, cap at 10 with notice; the
  read-only badge follows `session.access.canWrite` and disappears when it is true or absent.
- **Coded against the web API described by the orchestrator, not run against it**: `GET …/documents`,
  `session.access`, `referencedDocumentIds` on `POST …/agent`. The real response shapes must be checked when
  web ships them (`specs/045-tenant-chat-pwa/contracts/chat-api.md`).
- **Responsive shell verified in jsdom** (`tests/screens/Desktop.test.tsx`, `matchMedia` mocked by
  `setViewport`): at ≥ 768 px `/kb/:id` renders list + conversation, `/` list + empty state, `/settings`
  list + settings, the source is `role="complementary"` and Enter sends; below it the stacked navigation,
  the source dialog and "Enter = newline" hold (TS-397). The visual result at a real 768–1280 px
  viewport is **not** verified (no browser run).
- **Verified against web's API surface** (read, not run): `src/lib/chat/route.ts` answers a bare `404` when
  `chatEnabled()` is false and `chatError(404, 'not_found', …)` for a missing document; the client tells the
  two apart by the JSON body (`tests/lib/api.test.ts`).

## Not yet verified

- Consumption from doctiling-web (`transpilePackages`, Tailwind glob, `(chat)` layout, PWA routes): the
  web side of the amendment is not written yet. The host's Tailwind `content` glob must keep covering
  `src/**/*.tsx` so the new `md:` classes are compiled.
- Install on a real iOS Safari / Android Chrome under `/{locale}/chat/` scope, full-screen launch, offline
  notice < 3 s (SC-008): needs a studio release with the chat mounted.
- `v0.4.0` / `v0.5.0` tags (owner pushes the tag after merge).

## Known debt

- See `DEBT.md`.
