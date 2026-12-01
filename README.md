# BHM Intelligence · visitor registration (GITEX Dubai, 8–11 Dec 2026)

One page for the Surface Pro at the stand's reception:

1. A visitor types their **name, email, organisation and role** and ticks the consent box (English or Arabic, right to left).
2. They may **book a 30-minute VIP meeting**: Calendly's booking page opens inside the page, already filled in.
3. After a short time without a touch, the page **clears itself** for the next visitor.

Staff hold the logo for 2.5 seconds, enter the PIN, and can see the entries, **export a CSV**, **save a backup**, restore one, or clear the tablet.

This is separate from the avatar stand app (`pluralityai/ai-consultant`) and from the Sanad app. It uses the same BHM Intelligence logo, colours and fonts as the avatar stand's screens.

## Where the data goes

- **Entries stay on the tablet**, in the browser's own storage (IndexedDB). They survive the page closing and the tablet restarting. Each save is confirmed before the visitor moves on.
- **No server.** GitHub Pages only serves the page's code. The built page carries a Content Security Policy, so the browser itself refuses to send anything anywhere except to load the page's own files and to show Calendly.
- **Calendly** gets the visitor's name, email, organisation and role only when the visitor taps "Book a VIP meeting". They travel in the address of Calendly's booking page, over HTTPS.
- The entry's ID goes to Calendly as `utm_content`, so a booking can be matched to its entry.
- **Never put exports or backups in git.** `.gitignore` already refuses `*.csv` and `bhm-leads-backup-*`.

## Change before the stand opens

Everything is in [`src/config.ts`](src/config.ts):

| Setting | What |
|---|---|
| `calendlyUrl` | The VIP booking page: `https://calendly.com/bhm-intelligence/vip-meeting-at-gitex-global-2026`. When the tablet is offline, "Book a VIP meeting" records the wish ("VIP to follow up") and tells the visitor the team will contact them. |
| `calendlyAnswers` | Which Calendly question gets the organisation (`a1`) and which gets the role (`a2`), in the order of the questions on the event. |
| `idle` | Time without a touch before the page clears: form 60 s, booking 3 min, with a 10 s "Are you still there?" countdown first. |
| `consentVersion` | Raise it whenever the consent wording in [`src/words.ts`](src/words.ts) changes. |

All visitor text, in English and Arabic, is in [`src/words.ts`](src/words.ts). **The Arabic is a first draft: BHM should check it, including the consent line.**

## Calendly: the VIP event

It is set up, in the BHM Intelligence Calendly account (Standard plan). That account also has the avatar's event, "Meeting with BHM Intelligence", which this event does not touch. The account's branding (logo, profile picture, no Calendly branding) applies to both.

- **Name:** VIP Meeting at GITEX GLOBAL 2026.
- **Duration:** 30 min. **Location:** in person, "BHM Intelligence stand, GITEX GLOBAL 2026, Dubai Exhibition Centre, Expo City Dubai".
- **Date range:** 8 Dec to 11 Dec 2026 only.
- **Hours:** 10:00 to 17:00 each day, the GITEX expo's opening hours, **time zone Dubai**. The last meeting starts at 16:30. These hours belong to this event only (a custom schedule).
- **Minimum scheduling notice:** 15 min, so walk-ins can book the same day.
- **Invitee questions:** Calendly's own **Name** (one field, not first and last) and **Email**, then:
  - question 1 = **Organisation** (`a1`)
  - question 2 = **Role** (`a2`)
- **Confirmation email:** Calendly sends it to the visitor.

## The Surface Pro

1. **Windows**
   - Time zone: (UTC+04:00) Abu Dhabi, Muscat.
   - Power: screen and sleep "Never" while plugged in.
   - **Pause Windows Update** until 12 Dec.
   - Touch keyboard: "Show the touch keyboard when there's no keyboard attached".
2. **Edge settings**
   - Turn **off** the autofill options: *Save and fill personal info*, *addresses*, *passwords* and *payment info*. Otherwise Edge could suggest one visitor's details to the next.
   - Make sure **"Clear browsing data when you close Microsoft Edge" is off**.
   - **Do not use InPrivate, a Guest profile or Edge's kiosk mode "public browsing"**: they wipe the entries.
3. Open the GitHub Pages address in Edge, then *Apps → Install this site as an app*. Open it from the Start menu. It opens full screen and runs with no internet. Installing it also lets Edge keep the data permanently; the staff screen shows whether it does.
4. Hold the logo, set a staff PIN (4–8 digits), and make one test entry.
5. Then export, check the CSV opens in Excel, and choose **Delete all** before the doors open.

**Updates:** a new version published to Pages reaches the tablet when it is online, and is applied at the next "clear for the next visitor". A visitor is never interrupted.

## Each day at the stand

From the staff screen, at lunch and at closing:

1. **Export CSV.** Edge asks where to save; choose the USB stick.
2. **Save backup** with a passphrase. Keep the passphrase away from the USB stick. The backup is encrypted, and **without the passphrase it cannot be read**.
3. The bar turns red when nothing has been saved off the tablet for 2 hours, or there are entries since the last save.

**Follow-ups:** entries marked "VIP to follow up" are visitors who wanted a meeting but did not finish booking, or the calendar could not be reached.

**After the event:** once the CSV is delivered to BHM, use **Delete all** on the tablet.

**Forgotten PIN:** Edge *Settings → Cookies and site permissions → Manage and delete cookies and site data*, for this site. **This also deletes every entry**, so only do it after an export.

## For developers

```powershell
npm ci
npm run dev        # http://127.0.0.1:5173, live reload (no offline worker, no content policy)
npm test           # unit tests: storage, CSV, backup, PIN, Calendly, idle clock
npm run build      # dist/: the page, its offline worker (sw.js) and content policy
npm run e2e        # after a build: the whole visit in Edge, online and offline; screenshots in e2e-out/
npm run check      # type-check, unit tests and build
npm run icons      # redraw the app icons from the logo
```

| File | What |
|---|---|
| `src/main.ts` | The visitor's screens and the clearing for the next visitor |
| `src/staff.ts` | PIN pad and staff screen |
| `src/db.ts` | IndexedDB |
| `src/csv.ts`, `src/backup.ts` | Export and backup |
| `src/calendly.ts` | The booking address and Calendly's messages |
| `src/idle.ts` | The idle clock |
| `src/words.ts` | Visitor text, EN and AR |
| `vite.config.ts` | Writes the offline worker and the content policy at build time |

**Publishing:** each push to `main` runs `.github/workflows/pages.yml`, which tests, builds and publishes to GitHub Pages. In the repository: *Settings → Pages → Source: GitHub Actions*.

**Fonts:** Outfit and IBM Plex Sans Arabic (SIL Open Font License) are bundled, so nothing loads from a font service.
