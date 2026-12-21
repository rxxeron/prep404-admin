'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type InputHTMLAttributes } from 'react';
import { AdminApiClient } from '../lib/api-client';
import type { ProfileDetails } from '../types/admin';

const PHOTO_PX = 320;

/** Crops the picture to a square and shrinks it, so any phone photo is small enough to upload. */
async function squareJpeg(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t prepare the picture.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PHOTO_PX, PHOTO_PX);
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, PHOTO_PX, PHOTO_PX);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('Could not read that picture.'))), 'image/jpeg', 0.85));
}

const LABELS: Record<string, string> = {
  displayName: 'name', phone: 'mobile number', whatsapp: 'WhatsApp number', university: 'university', subjects: 'subjects',
  dateOfBirth: 'date of birth', studentId: 'student ID', address: 'address', avatarUrl: 'picture', email: 'email',
};
const toForm = (d: ProfileDetails) => ({
  displayName: d.displayName ?? '', university: d.university ?? '', subjects: d.subjects.join(', '), phone: d.phone ?? '',
  whatsapp: d.whatsapp ?? '', dateOfBirth: d.dateOfBirth ?? '', studentId: d.studentId ?? '', address: d.address ?? '',
});
type Form = ReturnType<typeof toForm>;
const message = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/** Everyone who signs in here has a profile, whatever their role. */
export function ProfileForm({ email, roleLabel, suggested }: {
  email: string;
  roleLabel: string;
  /** Used until a name or university has been saved. */
  suggested?: { name?: string | null; university?: string | null };
}) {
  const [details, setDetails] = useState<ProfileDetails | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // a save that finishes after sign-out (this page gone) must not change whoever is signed in now
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const suggestedName = suggested?.name ?? '';
  const suggestedUniversity = suggested?.university ?? '';
  useEffect(() => {
    let stale = false;
    AdminApiClient.fetchMyDetails().then((d) => {
      if (stale) return;
      const loaded = toForm(d);
      setDetails(d);
      setForm({ ...loaded, displayName: loaded.displayName || suggestedName, university: loaded.university || suggestedUniversity });
      setNote(null);
    }).catch((err) => { if (!stale) setNote({ ok: false, text: message(err, 'Could not load your profile.') }); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a refreshed sign-in or a new suggestion must not reload the form over typed text
  }, [attempt]);

  const heading = (
    <div>
      <h2 className="text-xl font-semibold text-white">Your profile</h2>
      <p className="text-xs text-slate-400">{email} · <span className="capitalize">{roleLabel}</span></p>
    </div>
  );
  if (!form || !details) {
    return (
      <section className="max-w-xl space-y-3">
        {heading}
        {note ? (
          <>
            <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{note.text}</p>
            <button type="button" onClick={() => { setNote(null); setAttempt((n) => n + 1); }} className="min-h-11 rounded-xl border border-white/[0.07] bg-[#1F2937] px-4 text-xs font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Try again</button>
          </>
        ) : <p role="status" className="text-xs text-slate-400">Loading…</p>}
      </section>
    );
  }

  const set = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });
  const run = async (work: () => Promise<string>, fallback: string) => {
    setBusy(true);
    setNote(null);
    try {
      const text = await work();
      if (mounted.current) setNote({ ok: true, text });
    } catch (err) {
      if (mounted.current) setNote({ ok: false, text: message(err, fallback) });
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    // the fields are locked until this finishes, because the saved values are written back
    void run(async () => {
      const orNull = (v: string) => v.trim() || null;
      const wanted = {
        displayName: form.displayName.trim(), university: orNull(form.university), subjects: form.subjects.split(',').map((s) => s.trim()).filter(Boolean),
        phone: orNull(form.phone), whatsapp: orNull(form.whatsapp), dateOfBirth: orNull(form.dateOfBirth), studentId: orNull(form.studentId), address: orNull(form.address),
      };
      // only what was edited, so a change made in another window meanwhile is not undone
      const changes = Object.fromEntries(Object.entries(wanted).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(details[k as keyof ProfileDetails])));
      const saved = await AdminApiClient.saveMyDetails({ ...changes, email });
      if (mounted.current) { setDetails(saved); setForm(toForm(saved)); }
      return 'Saved.';
    }, 'Could not save.');
  };
  const changePhoto = (file: File | undefined) => {
    if (!file) return;
    void run(async () => {
      if (!details.displayName) throw new Error('Save your name first, then add a picture.');
      const jpeg = await squareJpeg(file);
      if (!mounted.current) return ''; // signed out meanwhile: it must not go to the next account
      const { avatarUrl } = await AdminApiClient.saveMyPhoto(jpeg);
      if (mounted.current) setDetails((d) => d && { ...d, avatarUrl, missing: d.missing.filter((m) => m !== 'avatarUrl') });
      return 'Picture saved.';
    }, 'Could not save the picture.');
  };

  const field = 'mt-1 w-full rounded-xl border border-white/[0.07] bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]';
  const label = 'block text-xs font-semibold text-slate-400';
  const input = (key: keyof Form, text: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={label}>{text}<input value={form[key]} onChange={set(key)} className={`${field} h-11`} {...props} /></label>
  );
  return (
    <form onSubmit={save} className="max-w-2xl space-y-5" aria-label="Your profile">
      {heading}
      {details.missing.length > 0 && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-400/10 p-3 text-xs text-amber-800 dark:text-amber-200">Still to add: {details.missing.map((m) => LABELS[m] ?? m).join(', ')}.</p>
      )}

      <fieldset disabled={busy} className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#1F2937] p-4">
        <legend className="px-1 text-sm font-bold text-white">Shown when you reply as a mentor</legend>
        <div className="flex items-center gap-4">
          {details.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
            <img src={details.avatarUrl} alt="Your profile picture" className="h-20 w-20 rounded-full object-cover" />
          ) : (
            <div aria-hidden="true" className="flex h-20 w-20 items-center justify-center rounded-full bg-[#542747] text-2xl font-bold text-white">{form.displayName.trim().slice(0, 1).toUpperCase() || '?'}</div>
          )}
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-white/[0.07] bg-[#1F2937] px-4 text-xs font-semibold text-white focus-within:border-[#FF7A36] hover:border-[#FF7A36]">
            {details.avatarUrl ? 'Change picture' : 'Add a picture'}
            <input type="file" accept="image/*" disabled={busy} className="sr-only" onChange={(e) => { changePhoto(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input('displayName', 'Name', { required: true, minLength: 2, maxLength: 60 })}
          {input('university', 'University', { maxLength: 120, placeholder: 'BUET' })}
        </div>
      </fieldset>

      <fieldset disabled={busy} className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#1F2937] p-4">
        <legend className="px-1 text-sm font-bold text-white">Private to you</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {input('subjects', 'Subjects, separated by commas', { placeholder: 'Physics, Math' })}
          {input('studentId', 'Student ID', { maxLength: 40 })}
          {input('phone', 'Mobile number', { type: 'tel', autoComplete: 'tel', placeholder: '01XXXXXXXXX' })}
          {input('whatsapp', 'WhatsApp number', { type: 'tel', placeholder: '01XXXXXXXXX' })}
          {input('dateOfBirth', 'Date of birth', { type: 'date' })}
          <label className={label}>Email<input readOnly value={details.email ?? email} className={`${field} h-11 text-slate-400`} /></label>
        </div>
        <label className={label}>Address<textarea rows={2} maxLength={300} value={form.address} onChange={set('address')} className={`${field} py-2`} /></label>
      </fieldset>

      {note && <p role={note.ok ? 'status' : 'alert'} className={`text-xs ${note.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>{note.text}</p>}
      <button type="submit" disabled={busy || form.displayName.trim().length < 2} className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white hover:bg-[#E85D14] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#542747] focus-visible:ring-offset-2">
        {busy ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
