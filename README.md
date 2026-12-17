# VLSI Using Verilog — Class Test (MCQ)

An online-ready class test for **30 multiple-choice questions** on VLSI and Verilog.

- **Student page (GitHub Pages):** `https://<your-username>.github.io/vlsi-quiz/`
- **Teacher dashboard:** `https://<your-username>.github.io/vlsi-quiz/teacher.html` (password protected)
- **Stays online 24/7** — works from any phone/computer, even when the teacher's PC is off.
- Students enter their **name and register number** before starting.
- Auto-scored (1 mark per question, pass mark 15/30). Correct answers are never sent to the student page.
- Every result is stored in **Supabase** (free cloud Postgres) and shown on the teacher dashboard with search, sort, CSV export, per-question details, and delete/clear options.
- Only **one submission per register number** is accepted.

## Architecture

| Part | Where it lives | Purpose |
|---|---|---|
| `index.html`, `css/`, `js/` | GitHub Pages (public) | Student quiz + teacher dashboard (static files only) |
| `supabase/schema.sql` | Supabase SQL Editor | Creates private tables and the public API functions (grading happens inside the database) |
| `supabase/seed.sql` (private, not in Git) | Supabase SQL Editor | Loads the 30 questions, answer key, teacher password and any migrated results |
| `js/config.js` | GitHub Pages (public) | Supabase Project URL + **anon/public** key (safe to be public) |

The answer key lives only in the private `private` schema inside Supabase, which is not reachable through the public API. The website calls `security definer` Postgres functions to fetch questions (without answers), check a register number, submit and grade a test, and (with the teacher password) read/delete results.

## One-time setup

### 1. Create the Supabase backend (free)

1. Sign up at <https://supabase.com> and create a new project (Free plan, region closest to you). Wait 1–2 minutes for it to finish provisioning.
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
3. Open a new query, paste the contents of `supabase/seed.sql` (kept private on the teacher's PC, **not** in GitHub), replace `CHANGE-ME-TEACHER-PASSWORD` with your own teacher password, and click **Run**.
4. Go to **Project Settings → API** and copy:
   - **Project URL** (looks like `https://abcdefghijklm.supabase.co`)
   - **anon / public** key (the long key labelled `anon` `public`)

### 2. Connect the website

Edit `js/config.js` and paste the Project URL and anon key:

```js
window.QUIZ_CONFIG = {
  supabaseUrl: 'https://abcdefghijklm.supabase.co',
  supabaseAnonKey: 'eyJhbGciOi...'
};
```

Commit and push to GitHub.

### 3. Turn on GitHub Pages

On GitHub: **Repository → Settings → Pages → Build and deployment**:

- Source: **Deploy from a branch**
- Branch: **main** / **(root)**
- Save.

After a minute the site is live at `https://<your-username>.github.io/vlsi-quiz/`. Share only the student link with the class group. The teacher page is at `.../teacher.html` and asks for the teacher password.

## Using the test

### Student flow
1. Open the shared student link on a phone or computer.
2. Enter full name and register number → **Start Test**.
3. Answer 30 questions (one at a time). Use the question navigator, number keys `1–4`, or `A–D`.
4. **Review & Submit** → confirm. Unanswered questions are allowed but score zero.
5. The result screen shows score, percentage, pass/fail, correct/incorrect/unanswered counts, and time taken. Correct answers are not shown to students.
6. If a student loses connection or refreshes mid-test, progress is kept on that device; re-entering the same name and register number restores the answers.

### Teacher dashboard
- Open `https://<your-username>.github.io/vlsi-quiz/teacher.html`.
- Enter the teacher password (stored in Supabase `private.settings`, set when you run `seed.sql`).
- View submissions, class average, highest score, pass rate; search, sort, view per-question details, export CSV, delete one result (so that register number can reattempt), or clear all results.
- Refreshes automatically every 15 seconds; **Refresh** updates it immediately. **Log out** locks the dashboard on a shared device.

### Changing the teacher password later
Run this in the Supabase SQL Editor with your new password:

```sql
update private.settings set value = 'YOUR-NEW-PASSWORD' where key = 'teacher_password';
```

### Editing the questions
Update the `private.questions` table in Supabase (SQL Editor) or edit `private/questions.json` on the teacher's PC and adapt the seed SQL, then re-run it. Keep `answer` as the zero-based index of the correct option (`0 = A`, `1 = B`, `2 = C`, `3 = D`).

## Local PC fallback (optional)

The original PowerShell server still works on this PC for LAN/offline use:

- `start-quiz-public.bat` — local server + temporary Cloudflare public link (works only while the PC and window stay on).
- `start-quiz.bat` — same-Wi-Fi/LAN only.

When the pages are opened from `localhost` or a LAN IP, `js/backend.js` automatically uses the local server's `/api/*` endpoints instead of Supabase. Those PC-only files (`server.ps1`, bat launchers, `private/`, `data/`, `tools/`, `supabase/seed.sql`) are excluded from Git via `.gitignore` so the answer key and local results are never published.

## Important notes

- **Supabase free tier:** projects pause after about a week without activity. If the quiz is used after a long break and the page says it cannot reach the quiz service, open the Supabase dashboard and restore/unpause the project (takes a few seconds). Student results are kept.
- **Never** put the Supabase `service_role` key in `js/config.js`; only the `anon` public key belongs there.
- The teacher page has no username — it only checks the teacher password inside Supabase before returning or changing results.
- Keep `supabase/seed.sql` and `private/questions.json` off GitHub — they contain the answer key.
- Do not post the teacher page link or password in the class group.

## Files

| File | Purpose |
|---|---|
| `index.html`, `js/app.js`, `js/backend.js`, `js/config.js`, `css/styles.css` | Student quiz (static site) |
| `teacher.html`, `js/teacher.js`, `css/teacher.css` | Teacher dashboard with password sign-in |
| `supabase/schema.sql` | Supabase tables, private schema, and public API functions |
| `supabase/seed.sql` | **Private (ignored by Git):** questions, answer key, teacher password, migrated results |
| `private/questions.json` | Local copy of the answer key (ignored by Git) |
| `server.ps1`, `start-quiz*.bat`, `get-cloudflared.bat`, `tools/` | Optional local PC server (ignored by Git) |
| `data/` | Local results of the PC server (ignored by Git) |
