import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { JobCreatedCard, JobsSheet } from '../../src/components/Jobs';
import { KbMenuSheet } from '../../src/components/KbMenuSheet';
import { proposedJobs } from '../../src/screens/Conversation';
import type { ChatJob } from '../../src/lib/api';
import { json, mockFetch, on, renderApp } from '../helpers/render';

// Web spec 045 FR-011 amendment 2026-12-06 d (TS-484..TS-486). Owner report: from the phone the agent "did not
// schedule" — the job it proposed stayed paused and the chat had no way to see or activate it.
const paused: ChatJob = {
  id: 'j1',
  name: 'Resumen semanal',
  status: 'paused',
  cron: '0 8 * * 1',
  timezone: 'America/Bogota',
  nextRunAt: null,
  ownerEmail: 'ana@tenant.test',
  pendingActivation: true,
  suspendedReason: null,
};
const jobsUrl = /\/kb1\/jobs$/;
const statusUrl = /\/kb1\/jobs\/j1\/status$/;

describe('JobsSheet', () => {
  it('[TS-484] an owner sees the jobs with their state and activates a paused one', async () => {
    let current = [{ ...paused }];
    const { calls } = mockFetch([
      { match: on('GET', jobsUrl), respond: () => json({ canManage: true, jobs: current }) },
      {
        match: on('PUT', statusUrl),
        respond: () => {
          current = [{ ...paused, status: 'active', pendingActivation: false, nextRunAt: '2026-12-07T13:00:00.000Z' }];
          return json({ status: 'active' });
        },
      },
    ]);
    renderApp(<JobsSheet kbId="kb1" open onOpenChange={() => {}} />, { language: 'es' });
    const row = await screen.findByTestId('job-row');
    expect(row).toHaveTextContent('Resumen semanal');
    expect(row).toHaveTextContent('Por activar');
    fireEvent.click(within(row).getByTestId('job-activate'));
    await waitFor(() => expect(screen.getByTestId('job-row')).toHaveTextContent('Activo'));
    expect(JSON.parse(String(calls.find((c) => statusUrl.test(c.url))!.init.body))).toEqual({ status: 'active' });
    expect(screen.getByTestId('job-pause')).toBeInTheDocument();
  });

  // QA 2026-12-07 (C9): the schedule reads in words, and a job is removed from the chat after a confirmation.
  it('shows the schedule in words and deletes a job once confirmed', async () => {
    let current = [{ ...paused }];
    const { calls } = mockFetch([
      { match: on('GET', jobsUrl), respond: () => json({ canManage: true, jobs: current }) },
      {
        match: on('DELETE', /\/kb1\/jobs\/j1$/),
        respond: () => {
          current = [];
          return json({ ok: true });
        },
      },
    ]);
    renderApp(<JobsSheet kbId="kb1" open onOpenChange={() => {}} />, { language: 'es' });
    const row = await screen.findByTestId('job-row');
    expect(within(row).getByTestId('job-schedule')).toHaveTextContent('cada lunes a las 8:00');
    expect(row).not.toHaveTextContent('0 8 * * 1');
    fireEvent.click(within(row).getByTestId('job-delete'));
    expect(calls.some((c) => c.init.method === 'DELETE')).toBe(false);
    fireEvent.click(await screen.findByTestId('job-delete-yes'));
    await waitFor(() => expect(screen.getByTestId('jobs-empty')).toBeInTheDocument());
    expect(calls.some((c) => c.init.method === 'DELETE' && /\/kb1\/jobs\/j1$/.test(c.url))).toBe(true);
  });

  it('someone who does not manage the base is told who does, and sees no controls', async () => {
    mockFetch([{ match: on('GET', jobsUrl), respond: () => json({ canManage: false, jobs: [] }) }]);
    renderApp(<JobsSheet kbId="kb1" open onOpenChange={() => {}} />, { language: 'es' });
    expect(await screen.findByTestId('jobs-not-manager')).toHaveTextContent('Solo el dueño o un administrador');
    expect(screen.queryByTestId('job-activate')).toBeNull();
  });

  it('a job that no longer validates says to check it in the studio', async () => {
    mockFetch([
      { match: on('GET', jobsUrl), respond: () => json({ canManage: true, jobs: [paused] }) },
      { match: on('PUT', statusUrl), respond: () => json({ error: 'job_invalid', errors: [] }, 422) },
    ]);
    renderApp(<JobsSheet kbId="kb1" open onOpenChange={() => {}} />, { language: 'es' });
    fireEvent.click(await screen.findByTestId('job-activate'));
    expect(await screen.findByText(/revisa el trabajo en el estudio/)).toBeInTheDocument();
  });
});

describe('JobCreatedCard', () => {
  it('[TS-485] under the answer, the proposed job shows paused with Activar for an owner', async () => {
    mockFetch([{ match: on('GET', jobsUrl), respond: () => json({ canManage: true, jobs: [paused] }) }]);
    let opened = false;
    renderApp(<JobCreatedCard kbId="kb1" jobId="j1" name="Resumen semanal" onOpenList={() => (opened = true)} />, { language: 'es' });
    const card = await screen.findByTestId('job-created-card');
    await waitFor(() => expect(within(card).getByTestId('job-activate')).toBeInTheDocument());
    expect(card).toHaveTextContent('Quedó en pausa con un ensayo');
    fireEvent.click(within(card).getByTestId('job-open-list'));
    expect(opened).toBe(true);
  });

  it('for someone who cannot activate it, says who can', async () => {
    mockFetch([{ match: on('GET', jobsUrl), respond: () => json({ canManage: false, jobs: [] }) }]);
    renderApp(<JobCreatedCard kbId="kb1" jobId="j1" name="Resumen semanal" onOpenList={() => {}} />, { language: 'es' });
    expect(await screen.findByText('Lo activa el dueño o un administrador de la base.')).toBeInTheDocument();
    expect(screen.queryByTestId('job-activate')).toBeNull();
  });
});

describe('proposedJobs', () => {
  it('[TS-486] picks the applied schedule_job actions of each turn, once each', () => {
    const map = proposedJobs([
      { toolName: 'schedule_job', outcome: 'applied', targetKind: 'job', targetId: 'j1', targetTitle: 'A', turnId: 't1' },
      { toolName: 'schedule_job', outcome: 'applied', targetKind: 'job', targetId: 'j1', targetTitle: 'A', turnId: 't1' },
      { toolName: 'schedule_job', outcome: 'failed', targetKind: 'job', targetId: 'j2', turnId: 't1' },
      { toolName: 'append_block_to_doc', outcome: 'applied', targetKind: 'document', targetId: 'd1', turnId: 't1' },
      { toolName: 'set_job_status', outcome: 'applied', targetKind: 'job', targetId: 'j1', turnId: 't2' },
    ]);
    expect([...map.entries()]).toEqual([['t1', [{ id: 'j1', title: 'A' }]]]);
  });
});

describe('the base menu', () => {
  it('offers "Trabajos programados" to everyone and opens the list', async () => {
    mockFetch([{ match: on('GET', jobsUrl), respond: () => json({ canManage: false, jobs: [] }) }]);
    renderApp(<KbMenuSheet open onOpenChange={() => {}} kbId="kb1" role="collaborator" links={{}} />, { language: 'es' });
    fireEvent.click(await screen.findByTestId('menu-jobs'));
    expect(await screen.findByTestId('jobs-sheet')).toBeInTheDocument();
  });
});
