import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { JobsSheet } from '../../src/components/Jobs';
import { editableSchedule, jobPatch } from '../../src/components/JobEditor';
import type { ChatJob } from '../../src/lib/api';
import { json, mockFetch, on, renderApp } from '../helpers/render';

// QA 2026-12-07 (C9, owner decision): a job is edited from the chat — name, instructions, schedule.
const job: ChatJob = {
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
const detail = { id: 'j1', name: 'Resumen semanal', prompt: 'Resume lo pendiente.', schedule: { kind: 'weekly', weekday: 1, time: '08:00' }, timezone: 'America/Bogota' } as const;

describe('JobEditorSheet', () => {
  it('changes the schedule and sends only what changed', async () => {
    const { calls } = mockFetch([
      { match: on('GET', /\/kb1\/jobs$/), respond: () => json({ canManage: true, jobs: [job] }) },
      { match: on('GET', /\/kb1\/jobs\/j1$/), respond: () => json(detail) },
      { match: on('PATCH', /\/kb1\/jobs\/j1$/), respond: () => json({ id: 'j1' }) },
    ]);
    renderApp(<JobsSheet kbId="kb1" open onOpenChange={() => {}} />, { language: 'es' });
    fireEvent.click(within(await screen.findByTestId('job-row')).getByTestId('job-edit'));
    const editor = await screen.findByTestId('job-editor-kind');
    expect(screen.getByTestId('job-editor-save')).toBeDisabled();
    fireEvent.change(editor, { target: { value: 'daily' } });
    fireEvent.change(screen.getByTestId('job-editor-time'), { target: { value: '07:30' } });
    fireEvent.click(screen.getByTestId('job-editor-save'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PATCH')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init.method === 'PATCH')!.init.body))).toEqual({ schedule: { kind: 'daily', time: '07:30' } });
  });

  it('a rejected change says why and keeps the form open', async () => {
    mockFetch([
      { match: on('GET', /\/kb1\/jobs$/), respond: () => json({ canManage: true, jobs: [job] }) },
      { match: on('GET', /\/kb1\/jobs\/j1$/), respond: () => json(detail) },
      { match: on('PATCH', /\/kb1\/jobs\/j1$/), respond: () => json({ error: 'job_invalid', errors: [] }, 422) },
    ]);
    renderApp(<JobsSheet kbId="kb1" open onOpenChange={() => {}} />, { language: 'es' });
    fireEvent.click(within(await screen.findByTestId('job-row')).getByTestId('job-edit'));
    fireEvent.change(await screen.findByTestId('job-editor-name'), { target: { value: 'Otro nombre' } });
    fireEvent.click(screen.getByTestId('job-editor-save'));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se guardó');
    expect(screen.getByTestId('job-editor')).toBeInTheDocument();
  });

  it('a custom cron starts from a simple schedule and is only replaced when touched', () => {
    expect(editableSchedule({ kind: 'cron', expr: '0 8 1 * *' })).toEqual({ schedule: { kind: 'daily', time: '08:00' }, custom: true });
    const before = { ...detail, schedule: { kind: 'cron', expr: '0 8 1 * *' } } as const;
    expect(jobPatch(before, before.name, before.prompt, { kind: 'daily', time: '08:00' }, false)).toEqual({});
    expect(jobPatch(before, ' Nuevo ', before.prompt, { kind: 'daily', time: '08:00' }, true)).toEqual({ name: 'Nuevo', schedule: { kind: 'daily', time: '08:00' } });
  });
});
