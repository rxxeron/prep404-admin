import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { auditActionLabel } = await import('../src/lib/audit-labels.ts');
const { AuditList } = await import('../src/components/audit-list.tsx');

test('audit codes read as what happened', () => {
  for (const [code, words] of [
    ['question.approve', 'Question approved'],
    ['coupon.deactivate', 'Coupon switched off'],
    ['cohort.member_revoke', 'Cohort member removed'],
    ['exam_schedule.update', 'Exam schedule updated'],
    ['learner.attempts_view', 'Learner attempts viewed'],
    ['payment.approve_proposed', 'Payment approve proposed'],
    ['something.new_here', 'Something new here'],
    ['content:exam.draft_edit', 'Exam draft edited'],
    ['content:exam.incident.status', 'Exam incident status changed'],
    ['billing:cohort.member_revoke', 'Cohort member removed'],
  ]) assert.equal(auditActionLabel(code), words);
});

test('an audit row says who, what, on what and why', async () => {
  const row = { id: '1', action: 'question.reject', entityType: 'question', entityId: '9ce46237-0000-4000-8000-000000000000', actorName: 'Nadia', actorRole: 'content_lead', createdAt: '2026-12-22T09:30:00Z', metadata: { note: 'Two right answers in set_2027' } };
  const ui = await mount(AuditList, { entries: [row, { ...row, id: '2', entityType: '', entityId: '', actorName: 'the system', actorRole: null, metadata: { reason: 'wrong_answer' } }] }, () => answer({}));
  assert.match(ui.text(), /Question rejected.*By Nadia \(content lead\) · Question 9ce46237Reason: Two right answers in set_2027/);
  assert.match(ui.text(), /By the systemReason: wrong answer/);
  assert.equal(ui.host.querySelector('time').dateTime, '2026-12-22T09:30:00Z');
  await ui.unmount();
});
