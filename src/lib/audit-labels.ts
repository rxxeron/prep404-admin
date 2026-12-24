/** The audit log's action codes ("cohort.member_revoke") in plain words. */

/** Codes whose own words would not read as what happened. */
const SPECIAL: Record<string, string> = {
  'ai.crosscheck_question': 'Question checked with AI',
  'ai.generate_blueprint_questions': 'Blueprint questions made with AI',
  'ai.generate_variants': 'Question variants made with AI',
  'ai.mentor_chat': 'AI used for a mentor reply',
  'app_config.set': 'App settings changed',
  'db_portal.login': 'Signed in to the database page',
  'exam.incident.status': 'Exam incident status changed',
  'notification.broadcast': 'Message sent to learners',
  'panda.event_save': 'Panda event saved',
  'panda.gift': 'Panda gift given',
  'payment.link_sms': 'SMS linked to a payment',
  'payment.verify_sms': 'Payment approved from an SMS',
  'question.approve': 'Question approved',
  'question.reject': 'Question rejected',
  'question.request_changes': 'Changes asked for on a question',
  'question.key': 'Answer key of a question settled',
  'question_set.create_exam': 'Exam made from a question set',
  'sms_device.reset_key': 'SMS phone key reset',
  'staff.reset_password': 'Staff password reset',
  'staff.upsert': 'Staff access saved',
  'targets.learner_ids': 'Learner IDs for a target university viewed',
};

const DONE: Record<string, string> = {
  assign: 'assigned', block: 'blocked', close: 'closed', create: 'created', deactivate: 'switched off', delete: 'deleted', edit: 'edited',
  export: 'exported', generate: 'generated', lookup: 'looked up', pause: 'paused', reject: 'rejected', report: 'reported', reschedule: 'rescheduled',
  resolve: 'resolved', resume: 'resumed', resync: 'resynced', review: 'reviewed', revoke: 'removed', save: 'saved', unblock: 'unblocked',
  update: 'updated', upsert: 'saved', view: 'viewed',
};
const SHORT: Record<string, string> = { ai: 'AI', sms: 'SMS', id: 'ID', ids: 'IDs' };

export function auditWords(code: string): string {
  const text = code.split(/[._]+/).filter(Boolean).map((w) => SHORT[w] ?? w).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function auditActionLabel(code: string): string {
  const action = code.replace(/^[a-z]+:/, ''); // "content:exam.draft_edit": the service in front says nothing to a reader
  if (SPECIAL[action]) return SPECIAL[action];
  const last = action.split(/[._]/).pop() ?? '';
  return auditWords(DONE[last] ? action.slice(0, -last.length) + DONE[last] : action);
}
