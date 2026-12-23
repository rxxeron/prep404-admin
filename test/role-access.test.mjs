import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_TAB_IDS,
  adminPathForTab,
  adminTabForSection,
  canAccessAdminTab,
  defaultModulesForRole,
  defaultWorkspaceTab,
  isStaffRole,
  mapUiRoleToV2,
  mapV2StaffRole,
  QUESTION_AUTHOR_ROLES,
  STAFF_ROLES,
} from '../src/lib/role-access.ts';

// everyone has the profile page: see profile-page.test.mjs
const tabsFor = (role) => ADMIN_TAB_IDS.filter((tab) => tab !== 'profile' && canAccessAdminTab(role, tab));

test('super admins can access every admin section', () => {
  assert.deepEqual(tabsFor('super_admin'), ADMIN_TAB_IDS.filter((tab) => tab !== 'profile'));
});

test('staff roles only receive their assigned workspace sections', () => {
  assert.deepEqual(tabsFor('setter'), ['overview', 'authoring', 'pool', 'exams', 'analytics', 'coverage', 'universities', 'mentoring', 'questionSets']);
  assert.deepEqual(tabsFor('moderator'), ['overview', 'authoring', 'pool', 'exams', 'review', 'analytics', 'coverage', 'reports', 'aiReports', 'battleReports', 'universities', 'learners', 'mentoring', 'questionSets']);
  assert.deepEqual(tabsFor('scheduler'), ['overview', 'pool', 'exams', 'telemetry', 'analytics', 'incidents', 'coverage', 'notifications', 'universities', 'learners']);
  assert.deepEqual(tabsFor('support'), ['support', 'reports', 'aiReports', 'battleReports', 'learners', 'billing', 'mentoring', 'applications']);
  assert.deepEqual(tabsFor('finance'), ['overview', 'analytics', 'learners', 'billing']);
  assert.equal(canAccessAdminTab('admin', 'billing'), true);
  assert.equal(canAccessAdminTab('admin', 'staff'), false);
  assert.equal(canAccessAdminTab('admin', 'roles'), false);
  assert.equal(QUESTION_AUTHOR_ROLES.has('reviewer'), false);
});

test('all 8 real backend roles round-trip losslessly', () => {
  assert.deepEqual([...STAFF_ROLES], [
    'super_admin', 'admin', 'content_lead', 'question_setter', 'reviewer', 'support', 'finance', 'analyst',
  ]);
  for (const role of STAFF_ROLES) {
    assert.equal(mapV2StaffRole(role), role);
    assert.equal(mapUiRoleToV2(role), role);
  }
});

test('unknown roles and tabs are denied', () => {
  assert.equal(isStaffRole('owner'), false);
  assert.equal(canAccessAdminTab('owner', 'overview'), false);
  assert.equal(canAccessAdminTab('super_admin', 'unknown'), false);
});

test('default workspace lands support staff in their queue', () => {
  assert.equal(defaultWorkspaceTab('support'), 'support');
  assert.equal(defaultWorkspaceTab('setter'), 'overview');
});

test('every admin tab has a matching direct route and the special report paths round-trip', () => {
  for (const tab of ADMIN_TAB_IDS) {
    const path = adminPathForTab(tab);
    assert.equal(path === '/' ? 'overview' : adminTabForSection(path.slice(1)), tab);
  }
  assert.equal(adminPathForTab('aiReports'), '/ai-reports');
  assert.equal(adminPathForTab('battleReports'), '/battle-reports');
  assert.equal(adminTabForSection('unknown'), null);
});

test('custom staff module permissions override role defaults for tab access and landing tab', () => {
  assert.equal(canAccessAdminTab('setter', 'universities', null), true);
  assert.equal(canAccessAdminTab('setter', 'universities', ['stats', 'blueprints']), true);
  assert.equal(canAccessAdminTab('setter', 'authoring', ['stats', 'blueprints']), false);
  assert.equal(canAccessAdminTab('setter', 'universities', ['exams']), false);
  assert.equal(defaultWorkspaceTab('setter', ['exams']), 'exams');
  assert.equal(defaultWorkspaceTab('support', ['blueprints', 'stats']), 'overview');
  assert.deepEqual(defaultModulesForRole('setter'), ['questions', 'blueprints', 'exams', 'stats']);
});

test('when the access check fails nobody but a super admin sees a section', async () => {
  const { withoutCheckedAccess } = await import('../src/lib/role-access.ts');
  for (const role of ['admin', 'moderator', 'support', 'analyst']) {
    const user = withoutCheckedAccess({ role });
    assert.equal(user.accessUnchecked, true);
    for (const tab of ['overview', 'pool', 'learners', 'billing', 'audit', 'staff']) assert.equal(canAccessAdminTab(role, tab, user.permissions, user.access), false, `${role} ${tab}`);
    assert.equal(canAccessAdminTab(role, 'profile', user.permissions, user.access), true);
  }
  assert.deepEqual(withoutCheckedAccess({ role: 'super_admin' }), { role: 'super_admin' });
});
