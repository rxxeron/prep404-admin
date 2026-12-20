import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import React, { useState, useEffect } from 'react';
import { AdminApiClient } from '../lib/api-client';

export const UniversityAcademicsTab: React.FC = () => {
  const [subTab, setSubTab] = useState<'targets' | 'universities' | 'institutions'>('targets');
  
  // Targets state
  const [targets, setTargets] = useState<any[]>([]);
  const [targetsLoading, setTargetsLoading] = useState(false);
  const [targetsState, setTargetsState] = useState<LoadState>('loading');
  const [unisState, setUnisState] = useState<LoadState>('loading');
  const [instState, setInstState] = useState<LoadState>('loading');
  const instReqRef = React.useRef(0);
  // a save can finish after the filter changed, so it reloads through the latest callback
  const loadInstRef = React.useRef<() => Promise<void>>(async () => {});

  // Universities state
  const [universities, setUniversities] = useState<any[]>([]);
  const [selectedUniId, setSelectedUniId] = useState<string | null>(null);
  const [selectedUniDetails, setSelectedUniDetails] = useState<any | null>(null);
  const [unisLoading, setUnisLoading] = useState(false);
  const [uniSearch, setUniSearch] = useState('');

  // Editing University modal
  const [editingUni, setEditingUni] = useState<any | null>(null);
  const [isCreatingUni, setIsCreatingUni] = useState(false);

  // Editing Pattern modal
  const [editingPattern, setEditingPattern] = useState<any | null>(null);
  const [isCreatingPattern, setIsCreatingPattern] = useState(false);

  // Editing Program modal
  const [editingProgram, setEditingProgram] = useState<any | null>(null);
  const [isCreatingProgram, setIsCreatingProgram] = useState(false);

  // Editing Academic Unit (Faculty/School) modal
  const [editingUnit, setEditingUnit] = useState<any | null>(null);
  const [isCreatingUnit, setIsCreatingUnit] = useState(false);

  // Editing Admission Cycle / Slot modal
  const [editingCycle, setEditingCycle] = useState<any | null>(null);
  const [isCreatingCycle, setIsCreatingCycle] = useState(false);

  // Institutions state
  const [institutions, setInstitutions] = useState<any[]>([]);
  const [instTotal, setInstTotal] = useState(0);
  const [instSearch, setInstSearch] = useState('');
  const [instType, setInstType] = useState('all');
  const [instPage, setInstPage] = useState(0);
  const [instLoading, setInstLoading] = useState(false);
  const [editingInst, setEditingInst] = useState<any | null>(null);
  const [isCreatingInst, setIsCreatingInst] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const flashSuccess = (msg: string) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(null), 4000);
  };

  // 1. Load targets
  const loadTargets = async () => {
    setTargetsLoading(true);
    try {
      const data = await AdminApiClient.fetchUniversityTargetsSummary();
      setTargets(data);
      setTargetsState('ready');
    } catch (err: any) {
      setTargetsState(afterFailure);
      setActionError(err.message || 'Failed to load university targets');
    } finally {
      setTargetsLoading(false);
    }
  };

  // 2. Load universities
  const loadUniversities = async () => {
    setUnisLoading(true);
    try {
      const data = await AdminApiClient.fetchUniversitiesFull();
      setUniversities(data);
      setUnisState('ready');
      if (data.length > 0 && !selectedUniId) {
        setSelectedUniId(data[0].id);
        void loadUniDetails(data[0].id);
      }
    } catch (err: any) {
      setUnisState(afterFailure);
      setActionError(err.message || 'Failed to load universities');
    } finally {
      setUnisLoading(false);
    }
  };

  const loadUniDetails = async (id: string) => {
    try {
      const data = await AdminApiClient.fetchUniversityDetails(id);
      setSelectedUniDetails(data);
    } catch (err: any) {
      setActionError(err.message || 'Failed to load university details');
    }
  };

  // 3. Load institutions
  const loadInstitutions = async () => {
    const reqId = ++instReqRef.current;
    setInstLoading(true);
    try {
      const res = await AdminApiClient.fetchInstitutions({
        search: instSearch.trim() || undefined,
        type: instType !== 'all' ? instType : undefined,
        limit: 30,
        offset: instPage * 30,
      });
      if (instReqRef.current !== reqId) return;
      setInstitutions(res.institutions || []);
      setInstState('ready');
      setInstTotal(res.total || 0);
    } catch (err: any) {
      if (instReqRef.current !== reqId) return;
      setInstitutions([]);
      setInstState('failed');
      setActionError(err.message || 'Failed to load institutions');
    } finally {
      if (instReqRef.current === reqId) setInstLoading(false);
    }
  };
  useEffect(() => {
    loadInstRef.current = loadInstitutions;
  });

  useEffect(() => {
    if (subTab === 'targets') loadTargets();
    if (subTab === 'universities') loadUniversities();
    if (subTab === 'institutions') loadInstitutions();
  }, [subTab]);

  useEffect(() => {
    if (subTab === 'institutions') {
      const timer = setTimeout(() => {
        void loadInstitutions();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [instSearch, instType, instPage]);

  // University save
  const handleSaveUniversity = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setActionError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);
    const payload = {
      fullName: String(formData.get('fullName') || '').trim(),
      shortName: String(formData.get('shortName') || '').trim(),
      code: String(formData.get('code') || '').trim(),
      academicSystem: String(formData.get('academicSystem') || '').trim(),
      campusLocation: String(formData.get('campusLocation') || '').trim() || null,
      websiteUrl: String(formData.get('websiteUrl') || '').trim() || null,
      admissionPortalUrl: String(formData.get('admissionPortalUrl') || '').trim() || null,
      examFormatType: String(formData.get('examFormatType') || '').trim(),
      examPatternSummary: String(formData.get('examPatternSummary') || '').trim() || null,
      logoUrl: String(formData.get('logoUrl') || '').trim() || null,
    };

    try {
      if (editingUni) {
        await AdminApiClient.updateUniversity(editingUni.id, payload);
        flashSuccess('University updated successfully!');
      } else {
        await AdminApiClient.createUniversity(payload);
        flashSuccess('University created successfully!');
      }
      setEditingUni(null);
      setIsCreatingUni(false);
      await loadUniversities();
      if (selectedUniId) await loadUniDetails(selectedUniId);
    } catch (err: any) {
      setActionError(err.message || 'Failed to save university');
    }
  };

  // Pattern save
  const handleSavePattern = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedUniId) return;
    setActionError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    let sections = [];
    try {
      const rawSections = String(formData.get('sectionsJson') || '[]');
      sections = JSON.parse(rawSections);
    } catch {
      setActionError('Invalid JSON format for sections.');
      return;
    }

    const payload = {
      patternName: String(formData.get('patternName') || '').trim(),
      testArchetype: String(formData.get('testArchetype') || 'standard').trim(),
      totalMarks: Number(formData.get('totalMarks')) || 100,
      durationMinutes: Number(formData.get('durationMinutes')) || 60,
      hasNegativeMarking: formData.get('hasNegativeMarking') === 'on',
      negativeMarkingPenalty: Number(formData.get('negativeMarkingPenalty')) || 0.25,
      hasViva: formData.get('hasViva') === 'on',
      sections,
    };

    try {
      if (editingPattern) {
        await AdminApiClient.updatePattern(editingPattern.id, payload);
        flashSuccess('Exam pattern updated successfully!');
      } else {
        await AdminApiClient.createPattern(selectedUniId, payload);
        flashSuccess('Exam pattern created successfully!');
      }
      setEditingPattern(null);
      setIsCreatingPattern(false);
      await loadUniDetails(selectedUniId);
    } catch (err: any) {
      setActionError(err.message || 'Failed to save pattern');
    }
  };

  // Program save
  const handleSaveProgram = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedUniId) return;
    setActionError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    const payload = {
      name: String(formData.get('name') || '').trim(),
      degreeType: String(formData.get('degreeType') || 'bachelor').trim(),
      trackCategory: String(formData.get('trackCategory') || 'engineering').trim(),
      totalCredits: Number(formData.get('totalCredits')) || null,
      durationYears: Number(formData.get('durationYears')) || null,
    };

    try {
      if (editingProgram) {
        await AdminApiClient.updateProgram(editingProgram.id, payload);
        flashSuccess('Program updated successfully!');
      } else {
        await AdminApiClient.createProgram(selectedUniId, payload);
        flashSuccess('Program created successfully!');
      }
      setEditingProgram(null);
      setIsCreatingProgram(false);
      await loadUniDetails(selectedUniId);
    } catch (err: any) {
      setActionError(err.message || 'Failed to save program');
    }
  };

  // Academic Unit (Faculty/School) save
  const handleSaveAcademicUnit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedUniId) return;
    setActionError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    const payload = {
      name: String(formData.get('name') || '').trim(),
      shortCode: String(formData.get('shortCode') || '').trim() || null,
      unitType: String(formData.get('unitType') || 'faculty').trim(),
    };

    try {
      if (editingUnit) {
        await AdminApiClient.updateAcademicUnit(editingUnit.id, payload);
        flashSuccess('Faculty / Academic Unit updated successfully!');
      } else {
        await AdminApiClient.createAcademicUnit(selectedUniId, payload);
        flashSuccess('Faculty / Academic Unit created successfully!');
      }
      setEditingUnit(null);
      setIsCreatingUnit(false);
      await loadUniDetails(selectedUniId);
    } catch (err: any) {
      setActionError(err.message || 'Failed to save academic unit');
    }
  };

  // Admission Cycle / Slot save
  const handleSaveAdmissionCycle = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedUniId) return;
    setActionError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    const payload = {
      season: String(formData.get('season') || 'Spring').trim(),
      academicYear: Number(formData.get('academicYear')) || 2026,
      status: String(formData.get('status') || 'upcoming').trim(),
      slotNumber: Number(formData.get('slotNumber')) || 1,
      slotTitle: String(formData.get('slotTitle') || '').trim() || null,
      examDate: String(formData.get('examDate') || '').trim(),
      examTime: String(formData.get('examTime') || '').trim() || null,
      applicationDeadline: String(formData.get('applicationDeadline') || '').trim() || null,
      applicationFee: String(formData.get('applicationFee') || '৳ 1,500').trim(),
      venue: String(formData.get('venue') || '').trim() || null,
      notes: String(formData.get('notes') || '').trim() || null,
    };

    try {
      if (editingCycle) {
        await AdminApiClient.updateAdmissionCycle(editingCycle.id, payload);
        flashSuccess('Admission cycle updated successfully!');
      } else {
        await AdminApiClient.createAdmissionCycle(selectedUniId, payload);
        flashSuccess('Admission cycle created successfully!');
      }
      setEditingCycle(null);
      setIsCreatingCycle(false);
      await loadUniDetails(selectedUniId);
    } catch (err: any) {
      setActionError(err.message || 'Failed to save admission cycle');
    }
  };

  // Institution save
  const handleSaveInstitution = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setActionError(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    const payload = {
      eiin: String(formData.get('eiin') || '').trim() || null,
      nameEn: String(formData.get('nameEn') || '').trim(),
      nameBn: String(formData.get('nameBn') || '').trim() || null,
      isSchool: formData.get('isSchool') === 'on',
      isCollege: formData.get('isCollege') === 'on',
      isMadrasa: formData.get('isMadrasa') === 'on',
      isTechnical: formData.get('isTechnical') === 'on',
    };

    try {
      if (editingInst) {
        await AdminApiClient.updateInstitution(editingInst.id, payload);
        flashSuccess('Institution updated successfully!');
      } else {
        await AdminApiClient.createInstitution(payload);
        flashSuccess('Institution created successfully!');
      }
      setEditingInst(null);
      setIsCreatingInst(false);
      await loadInstRef.current();
    } catch (err: any) {
      setActionError(err.message || 'Failed to save institution');
    }
  };

  const filteredUnis = universities.filter((u) => {
    if (!uniSearch.trim()) return true;
    const q = uniSearch.toLowerCase();
    return u.fullName.toLowerCase().includes(q) || u.code.toLowerCase().includes(q) || u.shortName.toLowerCase().includes(q);
  });

  return (
    <section className="space-y-6">
      {/* Tab Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="text-base font-bold text-white">Universities, Exam Formats & Institutions</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Manage target universities, admission test patterns, subject sections, and schools & colleges database.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#111827] p-1">
          <button
            onClick={() => setSubTab('targets')}
            className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${subTab === 'targets' ? 'bg-[#FF7A36] text-white' : 'text-slate-400 hover:text-white'}`}
          >
            University Target List
          </button>
          <button
            onClick={() => setSubTab('universities')}
            className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${subTab === 'universities' ? 'bg-[#FF7A36] text-white' : 'text-slate-400 hover:text-white'}`}
          >
            Universities & Exam Patterns
          </button>
          <button
            onClick={() => setSubTab('institutions')}
            className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${subTab === 'institutions' ? 'bg-[#FF7A36] text-white' : 'text-slate-400 hover:text-white'}`}
          >
            Colleges & Schools
          </button>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/[0.08] p-4 text-xs text-rose-200">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-400/[0.08] p-4 text-xs text-emerald-200">
          {actionSuccess}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 1: UNIVERSITY TARGET LIST */}
      {/* ========================================================================= */}
      {subTab === 'targets' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              Candidate Target Distribution ({shown(targetsState, targets.length)} Target Preferences)
            </h3>
            <button
              onClick={loadTargets}
              disabled={targetsLoading}
              className="min-h-11 px-2 text-xs text-[#FF7A36] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Refresh
            </button>
          </div>

          {targetsLoading ? (
            <p className="py-8 text-center text-xs text-slate-400">Loading university targets...</p>
          ) : targets.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">{emptyMessage(targetsState, 'university targets', 'No student target preferences recorded yet.')}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {targets.map((item, idx) => (
                <article
                  key={idx}
                  className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-4 hover:border-white/[0.15] transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {item.logoUrl ? (
                        <img src={item.logoUrl} alt={item.universityCode} className="h-10 w-10 rounded-xl object-contain bg-white/10 p-1" />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF7A36]/15 font-bold text-xs text-[#FF7A36]">
                          {item.universityCode || item.targetIdentifier}
                        </div>
                      )}
                      <div>
                        <h4 className="text-sm font-bold text-white">
                          {item.universityFullName || item.universityShortName || item.targetIdentifier}
                        </h4>
                        <span className="text-[11px] text-slate-400 uppercase tracking-wide">
                          Code: {item.universityCode || item.targetIdentifier}
                        </span>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#FF7A36]/15 px-2.5 py-1 text-xs font-bold text-[#FF7A36]">
                      {item.candidateCount} students
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-white/[0.05] pt-2.5 text-[11px] text-slate-400">
                    <span>Format: {item.examFormatType || 'Centralized'}</span>
                    <button
                      onClick={() => {
                        if (item.universityId) {
                          setSelectedUniId(item.universityId);
                          void loadUniDetails(item.universityId);
                        }
                        setSubTab('universities');
                      }}
                      className="min-h-11 px-2 text-[#FF7A36] hover:underline font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                    >
                      View Details →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: UNIVERSITIES CATALOG & EXAM PATTERNS */}
      {/* ========================================================================= */}
      {subTab === 'universities' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: University List */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Universities ({shown(unisState, universities.length)})</h3>
              <button
                onClick={() => { setEditingUni(null); setIsCreatingUni(true); }}
                className="min-h-11 rounded-lg bg-[#FF7A36] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                + Add University
              </button>
            </div>
            <input
              value={uniSearch}
              onChange={(e) => setUniSearch(e.target.value)}
              placeholder="Search universities..."
              className="h-9 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
            />
            <div className="max-h-[70vh] overflow-y-auto space-y-2 pr-1">
              {unisLoading && <p className="py-6 text-center text-xs text-slate-400">Loading universities...</p>}
              {filteredUnis.map((uni) => (
                <div
                  key={uni.id}
                  onClick={() => {
                    setSelectedUniId(uni.id);
                    void loadUniDetails(uni.id);
                  }}
                  className={`rounded-xl border p-3 cursor-pointer transition-all ${selectedUniId === uni.id ? 'border-[#FF7A36] bg-[#FF7A36]/[0.08] shadow-md shadow-black/20' : 'border-white/[0.06] bg-[#1F2937] hover:border-white/[0.12]'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-xs text-white line-clamp-1">{uni.fullName}</div>
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-mono text-amber-300 shrink-0">
                      {uni.code}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[10px] text-slate-400">
                    <span>{uni.patternCount || 0} Exam Formats</span>
                    <span>·</span>
                    <span>{uni.programCount || 0} Programs</span>
                    <span>·</span>
                    <span>{uni.examCount || 0} Active Tests</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Selected University Details & Exam Patterns */}
          <div className="lg:col-span-8 space-y-5">
            {selectedUniDetails?.university ? (
              <>
                {/* University Header Card */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#FF7A36]/20 px-2 py-0.5 font-mono text-xs font-bold text-[#FF7A36]">
                          {selectedUniDetails.university.code}
                        </span>
                        <h3 className="text-base font-bold text-white">
                          {selectedUniDetails.university.fullName}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {selectedUniDetails.university.campusLocation || 'Campus location not specified'} · System: {selectedUniDetails.university.academicSystem || 'Semester'}
                      </p>
                    </div>
                    <button
                      onClick={() => { setEditingUni(selectedUniDetails.university); setIsCreatingUni(false); }}
                      className="min-h-11 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                    >
                      Edit University
                    </button>
                  </div>

                  {selectedUniDetails.university.examPatternSummary && (
                    <div className="mt-3 rounded-xl border border-amber-300/10 bg-amber-400/[0.04] p-3 text-xs leading-relaxed text-amber-100/90">
                      <strong>Exam Summary:</strong> {selectedUniDetails.university.examPatternSummary}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-400">
                    {selectedUniDetails.university.websiteUrl && (
                      <a href={selectedUniDetails.university.websiteUrl} target="_blank" rel="noreferrer" className="text-[#FF7A36] underline">
                        Official Website ↗
                      </a>
                    )}
                    {selectedUniDetails.university.admissionPortalUrl && (
                      <a href={selectedUniDetails.university.admissionPortalUrl} target="_blank" rel="noreferrer" className="text-[#FF7A36] underline">
                        Admission Portal ↗
                      </a>
                    )}
                  </div>
                </div>

                {/* Faculties & Academic Units */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                    <div>
                      <h4 className="text-sm font-bold text-white">Faculties & Academic Units ({selectedUniDetails.units?.length || 0})</h4>
                      <p className="text-xs text-slate-400">Schools, faculties, and academic divisions governing degree programs.</p>
                    </div>
                    <button
                      onClick={() => { setEditingUnit(null); setIsCreatingUnit(true); }}
                      className="min-h-11 rounded-lg bg-[#FF7A36] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                    >
                      + Add Faculty / Unit
                    </button>
                  </div>

                  {selectedUniDetails.units?.length === 0 ? (
                    <p className="py-4 text-xs text-slate-400">No faculties or academic units defined yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selectedUniDetails.units?.map((u: any) => (
                        <div key={u.id} className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/20 p-3">
                          <div>
                            <div className="flex items-center gap-2">
                              {u.shortCode && (
                                <span className="rounded bg-sky-400/15 px-1.5 py-0.5 text-[10px] font-mono text-sky-300">
                                  {u.shortCode}
                                </span>
                              )}
                              <span className="font-semibold text-xs text-slate-200">{u.name}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-1 capitalize">
                              Type: {u.unitType} · {u.programCount ?? 0} Programs
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <button
                              onClick={() => { setEditingUnit(u); setIsCreatingUnit(false); }}
                              className="min-h-11 px-2 text-[11px] text-[#FF7A36] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                            >
                              Edit
                            </button>
                            <span className="text-slate-400 self-center">·</span>
                            <button
                              onClick={async () => {
                                if (confirm(`Remove faculty "${u.name}"?`)) {
                                  await AdminApiClient.deleteAcademicUnit(u.id);
                                  flashSuccess('Academic unit removed.');
                                  if (selectedUniId) await loadUniDetails(selectedUniId);
                                }
                              }}
                              className="min-h-11 px-2 text-[11px] text-rose-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                            >
                              Del
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Admission Cycles & Test Slots */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                    <div>
                      <h4 className="text-sm font-bold text-white">Admission Cycles & Test Slots ({selectedUniDetails.cycles?.length || 0})</h4>
                      <p className="text-xs text-slate-400">Manage real intake windows, slot dates, fees, and application deadlines.</p>
                    </div>
                    <button
                      onClick={() => { setEditingCycle(null); setIsCreatingCycle(true); }}
                      className="min-h-11 rounded-lg bg-[#FF7A36] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                    >
                      + Add Cycle / Slot
                    </button>
                  </div>

                  {selectedUniDetails.cycles?.length === 0 ? (
                    <p className="py-4 text-xs text-slate-400">No admission cycles or exam slots scheduled.</p>
                  ) : (
                    <div className="space-y-3">
                      {selectedUniDetails.cycles?.map((c: any) => (
                        <div key={c.id} className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-xs text-white">{c.slotTitle || `Slot ${c.slotNumber}`}</span>
                                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${c.status === 'upcoming' ? 'bg-emerald-500/20 text-emerald-300' : c.status === 'active' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-700 text-slate-300'}`}>
                                  {c.status}
                                </span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-slate-400">
                                <span><strong>Season:</strong> {c.season} {c.academicYear}</span>
                                <span>·</span>
                                <span><strong>Exam Date:</strong> {c.examDate} ({c.examTime || 'TBA'})</span>
                                <span>·</span>
                                <span><strong>Fee:</strong> {c.applicationFee}</span>
                                <span>·</span>
                                <span><strong>Deadline:</strong> {c.applicationDeadline ? c.applicationDeadline.split('T')[0] : 'N/A'}</span>
                              </div>
                              {c.venue && <div className="mt-1 text-[11px] text-slate-300"><strong>Venue:</strong> {c.venue}</div>}
                              {c.notes && <div className="mt-1 text-[10px] text-slate-400 italic">{c.notes}</div>}
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setEditingCycle(c); setIsCreatingCycle(false); }}
                                className="min-h-11 rounded px-2.5 py-1 text-[11px] text-[#FF7A36] hover:bg-[#FF7A36]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                              >
                                Edit
                              </button>
                              <button
                                onClick={async () => {
                                  if (confirm(`Delete admission cycle "${c.slotTitle || c.season}"?`)) {
                                    await AdminApiClient.deleteAdmissionCycle(c.id);
                                    flashSuccess('Admission cycle removed.');
                                    if (selectedUniId) await loadUniDetails(selectedUniId);
                                  }
                                }}
                                className="min-h-11 rounded px-2.5 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Admission Test Patterns (Exam Types) */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                    <div>
                      <h4 className="text-sm font-bold text-white">Admission Test Patterns & Exam Formats</h4>
                      <p className="text-xs text-slate-400">Configure exact question quotas, marks, and duration for each faculty.</p>
                    </div>
                    <button
                      onClick={() => { setEditingPattern(null); setIsCreatingPattern(true); }}
                      className="min-h-11 rounded-lg bg-[#FF7A36] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                    >
                      + Add Exam Format
                    </button>
                  </div>

                  {selectedUniDetails.patterns?.length === 0 ? (
                    <p className="py-4 text-xs text-slate-400">No exam patterns defined yet for this university.</p>
                  ) : (
                    <div className="space-y-3">
                      {selectedUniDetails.patterns.map((p: any) => (
                        <div key={p.id} className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="font-semibold text-xs text-white">{p.patternName}</div>
                              <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-400">
                                <span>Duration: {p.durationMinutes} mins</span>
                                <span>·</span>
                                <span>Total Marks: {p.totalMarks}</span>
                                <span>·</span>
                                <span>Negative: -{p.negativeMarkingPenalty ?? 0.25}</span>
                                <span>·</span>
                                <span>Viva: {p.hasViva ? 'Yes' : 'No'}</span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setEditingPattern(p); setIsCreatingPattern(false); }}
                                className="min-h-11 rounded px-2.5 py-1 text-[11px] text-[#FF7A36] hover:bg-[#FF7A36]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                              >
                                Edit
                              </button>
                              <button
                                onClick={async () => {
                                  if (confirm(`Delete pattern "${p.patternName}"?`)) {
                                    await AdminApiClient.deletePattern(p.id);
                                    flashSuccess('Pattern removed.');
                                    if (selectedUniId) await loadUniDetails(selectedUniId);
                                  }
                                }}
                                className="min-h-11 rounded px-2.5 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                              >
                                Delete
                              </button>
                            </div>
                          </div>

                          {/* Sections detail */}
                          {p.sections && Array.isArray(p.sections) && p.sections.length > 0 && (
                            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 border-t border-white/[0.04] pt-2.5">
                              {p.sections.map((sec: any, idx: number) => (
                                <div key={idx} className="rounded-lg bg-white/[0.03] p-2 text-[11px]">
                                  <div className="font-semibold text-slate-200">{sec.name || sec.title}</div>
                                  <div className="text-slate-400 mt-0.5">{sec.questions ?? '—'} Qs · {sec.marks ?? '—'} Marks</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Degree Programs */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                    <div>
                      <h4 className="text-sm font-bold text-white">Degree Programs ({selectedUniDetails.programs?.length || 0})</h4>
                      <p className="text-xs text-slate-400">Offered majors and tracks for this institution.</p>
                    </div>
                    <button
                      onClick={() => { setEditingProgram(null); setIsCreatingProgram(true); }}
                      className="min-h-11 rounded-lg bg-[#FF7A36] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                    >
                      + Add Program
                    </button>
                  </div>

                  {selectedUniDetails.programs?.length === 0 ? (
                    <p className="py-4 text-xs text-slate-400">No programs listed yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selectedUniDetails.programs.map((prog: any) => (
                        <div key={prog.id} className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/20 p-3">
                          <div>
                            <div className="font-semibold text-xs text-slate-200">{prog.name}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5 uppercase tracking-wide">
                              {prog.trackCategory || 'General'} · {prog.degreeType} · {prog.totalCredits ? `${prog.totalCredits} cr` : ''}
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <button
                              onClick={() => { setEditingProgram(prog); setIsCreatingProgram(false); }}
                              className="min-h-11 px-2 text-[11px] text-[#FF7A36] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                            >
                              Edit
                            </button>
                            <span className="text-slate-400 self-center">·</span>
                            <button
                              onClick={async () => {
                                if (confirm(`Remove program "${prog.name}"?`)) {
                                  await AdminApiClient.deleteProgram(prog.id);
                                  flashSuccess('Program removed.');
                                  if (selectedUniId) await loadUniDetails(selectedUniId);
                                }
                              }}
                              className="min-h-11 px-2 text-[11px] text-rose-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                            >
                              Del
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-10 text-center text-xs text-slate-400">
                Select a university from the left list to review its details and exam formats.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: COLLEGES & SCHOOLS */}
      {/* ========================================================================= */}
      {subTab === 'institutions' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={instSearch}
                onChange={(e) => { setInstPage(0); setInstSearch(e.target.value); }}
                placeholder="Search by school/college name or EIIN..."
                className="h-10 w-72 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
              />
              <select
                value={instType}
                onChange={(e) => { setInstPage(0); setInstType(e.target.value); }}
                className="h-10 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-xs text-slate-300 outline-none focus:border-[#FF7A36]"
              >
                <option value="all">All Types</option>
                <option value="college">Colleges (HSC / A-Level)</option>
                <option value="school">Schools (SSC / O-Level)</option>
              </select>
            </div>
            <button
              onClick={() => { setEditingInst(null); setIsCreatingInst(true); }}
              className="h-11 min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              + Add Institution
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#1F2937]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3">EIIN</th>
                  <th className="px-5 py-3">Institution Name (English / Bangla)</th>
                  <th className="px-5 py-3">Level / Category</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {instLoading ? (
                  <tr><td colSpan={4} className="py-8 text-center text-slate-400">Loading institutions...</td></tr>
                ) : institutions.length === 0 ? (
                  <tr><td colSpan={4} className="py-8 text-center text-slate-400">{emptyMessage(instState, 'institutions', 'No institutions found.')}</td></tr>
                ) : (
                  institutions.map((inst) => (
                    <tr key={inst.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3 font-mono text-slate-300">{inst.eiin || '—'}</td>
                      <td className="px-5 py-3">
                        <div className="font-semibold text-white">{inst.nameEn}</div>
                        {inst.nameBn && <div className="text-[11px] text-slate-400">{inst.nameBn}</div>}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex gap-1.5">
                          {inst.isCollege && <span className="rounded bg-sky-400/15 px-1.5 py-0.5 text-[10px] text-sky-300">College</span>}
                          {inst.isSchool && <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 text-[10px] text-emerald-300">School</span>}
                          {inst.isMadrasa && <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-300">Madrasa</span>}
                          {inst.isTechnical && <span className="rounded bg-violet-400/15 px-1.5 py-0.5 text-[10px] text-violet-300">Technical</span>}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => { setEditingInst(inst); setIsCreatingInst(false); }}
                          className="min-h-11 px-2 text-xs font-semibold text-[#FF7A36] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {instTotal > 30 && (
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Showing {shown(instState, `${instPage * 30 + 1}–${Math.min((instPage + 1) * 30, instTotal)}`)} of {shown(instState, instTotal.toLocaleString())}</span>
              <div className="flex gap-2">
                <button
                  disabled={instPage === 0}
                  onClick={() => setInstPage((p) => Math.max(0, p - 1))}
                  className="min-h-11 rounded-lg border border-white/[0.1] px-3 py-1.5 text-slate-300 hover:bg-white/[0.05] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  Prev
                </button>
                <button
                  disabled={(instPage + 1) * 30 >= instTotal}
                  onClick={() => setInstPage((p) => p + 1)}
                  className="min-h-11 rounded-lg border border-white/[0.1] px-3 py-1.5 text-slate-300 hover:bg-white/[0.05] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT UNIVERSITY */}
      {/* ========================================================================= */}
      {(editingUni || isCreatingUni) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveUniversity} className="w-full max-w-xl space-y-4 rounded-2xl border border-white/[0.1] bg-[#1F2937] p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">{editingUni ? 'Edit University' : 'Add New University'}</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="text-slate-300 font-semibold mb-1 block">Full University Name *</label>
                <input required name="fullName" defaultValue={editingUni?.fullName} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Short Name *</label>
                <input required name="shortName" defaultValue={editingUni?.shortName} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Code / Acronym *</label>
                <input required name="code" defaultValue={editingUni?.code} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200 uppercase" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">Academic System</label>
                <input name="academicSystem" defaultValue={editingUni?.academicSystem || 'Semester (Open Credit)'} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">Campus Location</label>
                <input name="campusLocation" defaultValue={editingUni?.campusLocation || ''} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">Exam Format Type</label>
                <input name="examFormatType" defaultValue={editingUni?.examFormatType || 'centralized'} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">Logo Image URL</label>
                <input name="logoUrl" defaultValue={editingUni?.logoUrl || ''} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div className="col-span-2">
                <label className="text-slate-300 mb-1 block">Official Website URL</label>
                <input name="websiteUrl" defaultValue={editingUni?.websiteUrl || ''} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div className="col-span-2">
                <label className="text-slate-300 mb-1 block">Exam Pattern Summary</label>
                <textarea rows={2} name="examPatternSummary" defaultValue={editingUni?.examPatternSummary || ''} className="w-full rounded-xl border border-white/[0.09] bg-[#111827] p-2 text-slate-200" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button type="button" onClick={() => { setEditingUni(null); setIsCreatingUni(false); }} className="h-11 min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Cancel</button>
              <button type="submit" className="h-11 min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT ADMISSION TEST PATTERN */}
      {/* ========================================================================= */}
      {(editingPattern || isCreatingPattern) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={handleSavePattern} className="w-full max-w-xl space-y-4 rounded-2xl border border-white/[0.1] bg-[#1F2937] p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">{editingPattern ? 'Edit Exam Pattern' : 'Add Admission Test Pattern'}</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="text-slate-300 font-semibold mb-1 block">Pattern Name *</label>
                <input required name="patternName" defaultValue={editingPattern?.patternName} placeholder="e.g. Engineering & Architecture Test" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Total Marks *</label>
                <input required type="number" name="totalMarks" defaultValue={editingPattern?.totalMarks || 100} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Duration (Minutes) *</label>
                <input required type="number" name="durationMinutes" defaultValue={editingPattern?.durationMinutes || 60} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">Negative Mark Penalty</label>
                <input type="number" step="0.05" name="negativeMarkingPenalty" defaultValue={editingPattern?.negativeMarkingPenalty ?? 0.25} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div className="flex items-center gap-4 pt-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" name="hasNegativeMarking" defaultChecked={editingPattern ? editingPattern.hasNegativeMarking : true} className="accent-[#FF7A36]" />
                  <span>Negative Marking</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" name="hasViva" defaultChecked={editingPattern ? editingPattern.hasViva : false} className="accent-[#FF7A36]" />
                  <span>Has Viva / Interview</span>
                </label>
              </div>
              <div className="col-span-2">
                <label className="text-slate-300 font-semibold mb-1 block">Sections (JSON Array: name, marks, questions, topics)</label>
                <textarea
                  rows={4}
                  name="sectionsJson"
                  defaultValue={editingPattern?.sections ? JSON.stringify(editingPattern.sections, null, 2) : '[\n  {"name": "English", "marks": 30, "questions": 30},\n  {"name": "Math", "marks": 40, "questions": 40}\n]'}
                  className="font-mono text-xs w-full rounded-xl border border-white/[0.09] bg-[#111827] p-3 text-slate-200"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button type="button" onClick={() => { setEditingPattern(null); setIsCreatingPattern(false); }} className="h-11 min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Cancel</button>
              <button type="submit" className="h-11 min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Save Pattern</button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT DEGREE PROGRAM */}
      {/* ========================================================================= */}
      {(editingProgram || isCreatingProgram) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveProgram} className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.1] bg-[#1F2937] p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">{editingProgram ? 'Edit Program' : 'Add Degree Program'}</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Program Name *</label>
                <input required name="name" defaultValue={editingProgram?.name} placeholder="e.g. B.Sc. in Computer Science & Engineering" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Faculty / Academic Unit</label>
                <select name="academicUnitId" defaultValue={editingProgram?.academicUnitId || ''} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200">
                  <option value="">General / Unassigned</option>
                  {selectedUniDetails?.units?.map((u: any) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.shortCode || u.unitType})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-semibold mb-1 block">Track Category *</label>
                  <select name="trackCategory" defaultValue={editingProgram?.trackCategory || 'engineering'} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200">
                    <option value="engineering">Engineering</option>
                    <option value="business">Business</option>
                    <option value="sciences">Sciences</option>
                    <option value="pharmacy">Pharmacy</option>
                    <option value="humanities">Humanities</option>
                    <option value="law">Law</option>
                    <option value="architecture">Architecture</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 font-semibold mb-1 block">Degree Type</label>
                  <input name="degreeType" defaultValue={editingProgram?.degreeType || 'bachelor'} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
                </div>
                <div>
                  <label className="text-slate-300 mb-1 block">Total Credits</label>
                  <input type="number" name="totalCredits" defaultValue={editingProgram?.totalCredits || 136} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
                </div>
                <div>
                  <label className="text-slate-300 mb-1 block">Duration (Years)</label>
                  <input type="number" step="0.5" name="durationYears" defaultValue={editingProgram?.durationYears || 4} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button type="button" onClick={() => { setEditingProgram(null); setIsCreatingProgram(false); }} className="h-11 min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Cancel</button>
              <button type="submit" className="h-11 min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Save Program</button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT ACADEMIC UNIT (FACULTY / SCHOOL) */}
      {/* ========================================================================= */}
      {(editingUnit || isCreatingUnit) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveAcademicUnit} className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.1] bg-[#1F2937] p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">{editingUnit ? 'Edit Faculty / School' : 'Add Faculty / Academic Unit'}</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Unit / Faculty Full Name *</label>
                <input required name="name" defaultValue={editingUnit?.name} placeholder="e.g. School of Engineering & Physical Sciences" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-semibold mb-1 block">Short Code / Acronym</label>
                  <input name="shortCode" defaultValue={editingUnit?.shortCode || ''} placeholder="e.g. SEPS" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200 uppercase" />
                </div>
                <div>
                  <label className="text-slate-300 font-semibold mb-1 block">Unit Type *</label>
                  <select name="unitType" defaultValue={editingUnit?.unitType || 'school'} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200">
                    <option value="school">School</option>
                    <option value="faculty">Faculty</option>
                    <option value="department">Department</option>
                    <option value="institute">Institute</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button type="button" onClick={() => { setEditingUnit(null); setIsCreatingUnit(false); }} className="h-11 min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Cancel</button>
              <button type="submit" className="h-11 min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Save Faculty</button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT ADMISSION CYCLE / SLOT */}
      {/* ========================================================================= */}
      {(editingCycle || isCreatingCycle) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveAdmissionCycle} className="w-full max-w-xl space-y-4 rounded-2xl border border-white/[0.1] bg-[#1F2937] p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">{editingCycle ? 'Edit Admission Cycle / Slot' : 'Add Admission Cycle & Test Slot'}</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Season *</label>
                <select name="season" defaultValue={editingCycle?.season || 'Spring'} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200">
                  <option value="Spring">Spring</option>
                  <option value="Summer">Summer</option>
                  <option value="Autumn">Autumn</option>
                  <option value="Fall">Fall</option>
                </select>
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Academic Year *</label>
                <input required type="number" name="academicYear" defaultValue={editingCycle?.academicYear || 2026} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Slot Number *</label>
                <input required type="number" name="slotNumber" defaultValue={editingCycle?.slotNumber || 1} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Status *</label>
                <select name="status" defaultValue={editingCycle?.status || 'upcoming'} className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200">
                  <option value="upcoming">Upcoming</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="text-slate-300 font-semibold mb-1 block">Slot Title / Intake Description *</label>
                <input required name="slotTitle" defaultValue={editingCycle?.slotTitle || ''} placeholder="e.g. Slot 1: Engineering & Architecture Entrance Exam" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Exam Date (YYYY-MM-DD) *</label>
                <input required name="examDate" defaultValue={editingCycle?.examDate || '2026-11-28'} placeholder="2026-11-28" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">Exam Time (Shift / Hours)</label>
                <input name="examTime" defaultValue={editingCycle?.examTime || '10:00 AM - 12:30 PM'} placeholder="10:00 AM - 12:30 PM" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Application Fee *</label>
                <input required name="applicationFee" defaultValue={editingCycle?.applicationFee || '৳ 1,500'} placeholder="৳ 1,500" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">Application Deadline</label>
                <input name="applicationDeadline" defaultValue={editingCycle?.applicationDeadline || ''} placeholder="2026-11-20T17:59:59+00:00" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div className="col-span-2">
                <label className="text-slate-300 mb-1 block">Exam Venue / Campus</label>
                <input name="venue" defaultValue={editingCycle?.venue || ''} placeholder="e.g. Permanent Campus, Bashundhara R/A, Dhaka" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div className="col-span-2">
                <label className="text-slate-300 mb-1 block">Notes & Format Guidelines</label>
                <textarea rows={2} name="notes" defaultValue={editingCycle?.notes || ''} placeholder="Any specific requirements or instructions..." className="w-full rounded-xl border border-white/[0.09] bg-[#111827] p-2 text-slate-200" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button type="button" onClick={() => { setEditingCycle(null); setIsCreatingCycle(false); }} className="h-11 min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Cancel</button>
              <button type="submit" className="h-11 min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Save Cycle</button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT INSTITUTION */}
      {/* ========================================================================= */}
      {(editingInst || isCreatingInst) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveInstitution} className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.1] bg-[#1F2937] p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">{editingInst ? 'Edit Institution' : 'Add Institution'}</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-semibold mb-1 block">Institution Name (English) *</label>
                <input required name="nameEn" defaultValue={editingInst?.nameEn} placeholder="e.g. Notre Dame College" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">Institution Name (Bangla)</label>
                <input name="nameBn" defaultValue={editingInst?.nameBn || ''} placeholder="e.g. নটর ডেম কলেজ" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div>
                <label className="text-slate-300 mb-1 block">EIIN Number</label>
                <input name="eiin" defaultValue={editingInst?.eiin || ''} placeholder="e.g. 108345" className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-slate-200" />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" name="isCollege" defaultChecked={editingInst ? editingInst.isCollege : true} className="accent-[#FF7A36]" />
                  <span>College (HSC)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" name="isSchool" defaultChecked={editingInst ? editingInst.isSchool : false} className="accent-[#FF7A36]" />
                  <span>School (SSC)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" name="isMadrasa" defaultChecked={editingInst ? editingInst.isMadrasa : false} className="accent-[#FF7A36]" />
                  <span>Madrasa</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" name="isTechnical" defaultChecked={editingInst ? editingInst.isTechnical : false} className="accent-[#FF7A36]" />
                  <span>Technical</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button type="button" onClick={() => { setEditingInst(null); setIsCreatingInst(false); }} className="h-11 min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Cancel</button>
              <button type="submit" className="h-11 min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Save</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
