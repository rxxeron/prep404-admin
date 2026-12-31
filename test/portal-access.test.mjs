import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const {
  canAccessAdminTab,
  canAuthorQuestions,
  canReviewQuestions,
  canScheduleExams,
  canViewExamResults,
  defaultPortalAccessForRole,
  defaultWorkspaceTab,
  errorMessageForStaffCode,
  PORTAL_TAB_CATALOG,
} = await import('../src/lib/role-access.ts');
const { StaffDirectory } = await import('../src/components/staff-directory.tsx');

test('PORTAL_TAB_CATALOG matches backend tabs and excludes super-admin-only tabs', () => {
  assert.equal(PORTAL_TAB_CATALOG.admin.some((t) => t.id === 'staff' || t.id === 'roles'), false);
  assert.deepEqual(
    PORTAL_TAB_CATALOG.staff.map((t) => t.id),
    ['classes', 'setter', 'curriculum', 'blueprints', 'questionSets', 'exams', 'cohorts', 'stats'],
  );
  assert.deepEqual(
    PORTAL_TAB_CATALOG.mentor.map((t) => t.id),
    ['open', 'mine', 'answered', 'closed', 'all'],
  );
});

test('canAccessAdminTab and defaultWorkspaceTab follow access.admin when present', () => {
  const access = { admin: ['pool', 'review'], staff: ['classes'] };
  assert.equal(canAccessAdminTab('analyst', 'pool', ['questions'], access), true);
  assert.equal(canAccessAdminTab('analyst', 'review', ['questions'], access), true);
  assert.equal(canAccessAdminTab('analyst', 'authoring', ['questions'], access), false);
  assert.equal(canAccessAdminTab('analyst', 'overview', ['stats'], access), false);
  assert.equal(canAccessAdminTab('analyst', 'profile', null, access), true);
  assert.equal(canAccessAdminTab('analyst', 'staff', null, { admin: ['staff'] }), false);
  assert.equal(canAccessAdminTab('analyst', 'roles', null, { admin: ['roles'] }), false);
  assert.equal(defaultWorkspaceTab('analyst', ['questions'], access), 'pool');

  // Portal-only staff/mentor user has no admin tabs
  assert.equal(canAccessAdminTab('analyst', 'overview', null, { staff: ['classes'] }), false);
  assert.equal(canAccessAdminTab('super_admin', 'staff', null, null), true);
});

test('action capability helpers respect access over legacy role lists', () => {
  // Backend stores role: 'analyst' for most portal-access users, even when they have authoring/review
  assert.equal(canAuthorQuestions({ role: 'analyst', access: { admin: ['authoring'] } }), true);
  assert.equal(canAuthorQuestions({ role: 'analyst', access: { admin: ['overview'] } }), false);
  assert.equal(canReviewQuestions({ role: 'analyst', access: { admin: ['review'] } }), true);
  assert.equal(canReviewQuestions({ role: 'analyst', access: { admin: ['pool'] } }), false);
  // Analyst is in legacy EXAM_SCHEDULER_ROLES, but when access excludes exams/telemetry it must be false
  assert.equal(canScheduleExams({ role: 'analyst', access: { admin: ['overview'] } }), false);
  assert.equal(canScheduleExams({ role: 'analyst', access: { admin: ['exams'] } }), true);
  assert.equal(canViewExamResults({ role: 'analyst', access: { admin: ['telemetry'] } }), true);
  assert.equal(canViewExamResults({ role: 'analyst', access: { admin: ['exams'] } }), false);
  assert.equal(canViewExamResults({ role: 'analyst', access: { admin: ['overview'] } }), false);
  // Legacy (access: null) falls back to role sets
  assert.equal(canScheduleExams({ role: 'analyst', access: null }), true);
  assert.equal(canReviewQuestions({ role: 'reviewer', access: null }), true);
});

test('defaultPortalAccessForRole pre-ticks tabs for legacy role-based accounts', () => {
  assert.equal(defaultPortalAccessForRole('super_admin'), 'full');
  const reviewer = defaultPortalAccessForRole('reviewer');
  assert.notEqual(reviewer, 'full');
  assert.ok(reviewer.admin?.includes('review'));
  assert.ok(reviewer.admin?.includes('pool'));
  assert.equal(reviewer.admin?.includes('staff'), false);
});

test('errorMessageForStaffCode maps backend error codes to plain language', () => {
  assert.match(errorMessageForStaffCode('already_staff', 'fallback'), /already has access/i);
  assert.match(errorMessageForStaffCode('account_deleted', 'fallback'), /deleted/i);
  assert.match(errorMessageForStaffCode('not_waiting', 'fallback'), /invitation|minute/i);
  assert.equal(errorMessageForStaffCode('unknown_code', 'fallback'), 'fallback');
});

test('StaffDirectory add form uses email + portal/tab picker without password, username, or full name', async () => {
  const requests = [];
  const view = await mount(StaffDirectory, { currentEmail: 'boss@prep404.app' }, (url, init) => {
    requests.push({ url, method: init?.method || 'GET', body: init?.body ? JSON.parse(init.body) : null });
    if (url.includes('/api/v2/management/staff') && (!init?.method || init.method === 'GET')) {
      return answer({
        items: [
          {
            user_id: 'u-waiting',
            email: 'newbie@prep404.app',
            display_name: null,
            role: 'analyst',
            is_active: true,
            permissions: ['classrooms'],
            access: { staff: ['classes'] },
            invited_at: '2026-12-20T10:00:00Z',
            accepted_at: null,
            created_at: '2026-12-20T10:00:00Z',
          },
          {
            user_id: 'u-legacy',
            email: 'legacy@prep404.app',
            display_name: 'Legacy Reviewer',
            role: 'reviewer',
            is_active: true,
            permissions: null,
            access: null,
            invited_at: null,
            accepted_at: null,
            created_at: '2026-01-01T00:00:00Z',
          },
        ],
      });
    }
    if (url.endsWith('/api/v2/management/staff') && init?.method === 'POST') {
      return answer({ userId: 'u-new', role: 'analyst', active: true, invited: true, access: { mentor: ['open'] } });
    }
    if (url.endsWith('/api/v2/management/staff/u-waiting/invite') && init?.method === 'POST') {
      return answer({ sent: true });
    }
    if (url.endsWith('/api/v2/management/staff/u-waiting') && init?.method === 'PUT') {
      return answer({ userId: 'u-waiting', role: 'analyst', active: false });
    }
    return answer({});
  });

  // No password input in add form
  assert.equal(view.host.querySelectorAll('input[type="password"]').length, 0);
  assert.match(view.text(), /Add or invite/i);
  assert.match(view.text(), /Invitation pending/i);
  assert.ok(view.button('Send again'));
  assert.ok(view.button('Cancel'));

  // Click Send again on waiting invite
  await view.click(view.button('Send again'));
  assert.ok(requests.some((r) => r.method === 'POST' && r.url.endsWith('/api/v2/management/staff/u-waiting/invite')));

  // Click Cancel on waiting invite -> PUT with active: false
  await view.click(view.button('Cancel'));
  const cancelReq = requests.find((r) => r.method === 'PUT' && r.url.endsWith('/api/v2/management/staff/u-waiting'));
  assert.ok(cancelReq);
  assert.equal(cancelReq.body.active, false);

  // Fill email and select Full admin, then submit Add or invite
  const emailInput = view.host.querySelector('input[type="email"]');
  assert.ok(emailInput);
  await view.fill(emailInput, 'invitee@prep404.app');
  const fullAdminToggle = view.host.querySelector('input[data-testid="add-full-admin"]');
  assert.ok(fullAdminToggle);
  await view.click(fullAdminToggle);
  const addForm = emailInput.closest('form');
  await view.submit(addForm);
  await view.settle();

  const postReq = requests.find((r) => r.method === 'POST' && r.url.endsWith('/api/v2/management/staff'));
  assert.ok(postReq);
  assert.deepEqual(postReq.body, { email: 'invitee@prep404.app', access: 'full' });
  assert.match(view.text(), /Invitation sent/i);
});

test('StaffDirectory renders each member profile (avatar, university, subjects, portal summary) and filters by search', async () => {
  const view = await mount(StaffDirectory, { currentEmail: 'boss@prep404.app' }, (url, init) => {
    if (url.includes('/api/v2/management/staff') && (!init?.method || init.method === 'GET')) {
      return answer({
        items: [
          {
            user_id: 'u-prof',
            email: 'tasnim@prep404.app',
            display_name: 'Dr. Tasnim Rahman',
            avatar_url: 'https://api.prep404.app/api/v2/avatars/tasnim.jpg',
            university: 'BUET',
            subjects: ['Physics', 'Higher Math'],
            role: 'analyst',
            is_active: true,
            permissions: ['classrooms', 'questions'],
            access: { staff: ['classes', 'setter'], mentor: ['open'] },
            invited_at: null,
            accepted_at: null,
            last_action_at: '2026-12-21T12:00:00Z',
            created_at: '2026-10-01T00:00:00Z',
          },
          {
            user_id: 'u-other',
            email: 'other@prep404.app',
            display_name: 'Nabil',
            avatar_url: null,
            university: 'DU',
            subjects: ['Chemistry'],
            role: 'super_admin',
            is_active: true,
            permissions: null,
            access: null,
            invited_at: null,
            accepted_at: null,
            last_action_at: null,
            created_at: '2026-10-02T00:00:00Z',
          },
        ],
      });
    }
    return answer({});
  });

  const img = view.host.querySelector('img[src="https://api.prep404.app/api/v2/avatars/tasnim.jpg"]');
  assert.ok(img, 'expected staff avatar image to render');
  assert.match(view.text(), /Dr\. Tasnim Rahman/);
  assert.match(view.text(), /BUET/);
  assert.match(view.text(), /Physics/);
  assert.match(view.text(), /Higher Math/);
  assert.match(view.text(), /Staff · 2 tabs/);
  assert.match(view.text(), /Mentor · 1 tab/);
  assert.match(view.text(), /Last active/i);

  // Search filter narrows to matching member
  const searchInput = view.host.querySelector('input[type="search"]');
  assert.ok(searchInput, 'expected staff directory search input');
  await view.fill(searchInput, 'BUET');
  assert.match(view.text(), /Dr\. Tasnim Rahman/);
  assert.doesNotMatch(view.text(), /other@prep404\.app/);
});

test('StaffDirectory matches You by userId and hides Reset password when email is null', async () => {
  const view = await mount(
    StaffDirectory,
    { currentEmail: 'qa.e2e.bot@prep404.app', currentUserId: 'u-me' },
    (url, init) => {
      if (url.includes('/api/v2/management/staff') && (!init?.method || init.method === 'GET')) {
        return answer({
          items: [
            {
              user_id: 'u-me',
              email: null,
              display_name: 'Prep404 QA Bot',
              role: 'super_admin',
              is_active: true,
              permissions: null,
              access: null,
              created_at: '2026-12-20T00:00:00Z',
            },
            {
              user_id: 'u-no-email',
              email: null,
              display_name: null,
              role: 'super_admin',
              is_active: true,
              permissions: null,
              access: null,
              created_at: '2026-12-14T00:00:00Z',
            },
          ],
        });
      }
      return answer({});
    },
  );

  // Current user gets You badge even when email is null
  assert.match(view.text(), /Prep404 QA Bot.*You/);
  assert.match(view.text(), /No email on file/);

  // Only the non-current account has Edit access; opening it hides Reset password because email is null
  const editBtns = [...view.host.querySelectorAll('button')].filter((b) => b.textContent.includes('Edit access'));
  assert.equal(editBtns.length, 1);
  await view.click(editBtns[0]);
  assert.equal(view.button('Reset password'), undefined);
});
