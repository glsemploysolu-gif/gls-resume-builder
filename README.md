# GLS Resume Builder

GLS Employment Solutions — Educate. Empower. Employ.

- `public/index.html`: the resume builder students use
- `public/instructor/`: the private instructor dashboard (opens at /instructor)
- `netlify/functions/`: saves finished resumes, sends them by email and keeps the dashboard data private
- `netlify.toml`: tells Netlify how to publish the site

## Settings to add in Netlify (Site configuration → Environment variables)

| Name | What to put |
|---|---|
| `INSTRUCTOR_PASSWORD` | The password for the instructor dashboard (12+ characters) |
| `ACCESS_CODES` | `GLS3030=GLS Workshops` (add more as `; CODE=Program name`) |
| `RESEND_API_KEY` | The API key from resend.com |
| `FROM_EMAIL` | `GLS Employment Solutions <resumes@glsempsolutions.com>` |
| `REPLY_TO` | (optional) the address students should reply to |

Saved resumes are kept 2 years, then removed automatically each day.
