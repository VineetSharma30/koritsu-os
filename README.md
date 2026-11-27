<p align="center"><img src="public/assets/mark.svg" alt="" width="72" height="72"></p>
<h1 align="center">Koritsu OS</h1>
<p align="center">A personal organizer that runs as a desktop in your browser. Plan the day, keep up with people, and pick up where you left off.</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#the-desktop">Desktop guide</a> ·
  <a href="#plan-your-day">Daily planning</a> ·
  <a href="#terminal">Terminal</a> ·
  <a href="#back-up-and-restore">Backup</a> ·
  <a href="#development">Development</a>
</p>

![The Blue Hour desktop with the Blue Balcony wallpaper, clock, Focus tasks and Day plan widgets, and application dock](docs/media/desktop.webp)

## Quick start

Install **Node.js 22.18 or later** with npm. Open a terminal in the project folder containing `package.json` and run these commands.

```sh
npm ci
npm run dev
```

1. Open the local URL printed by Vite, usually [localhost:5173](http://localhost:5173).
2. Choose a username and a password of at least eight characters. Select **Start my workspace** to begin empty or **Explore demo** to try sample records. Then select **Create & enter desktop**.
3. In **Quick capture**, type a task such as “Pick up groceries,” choose **Habit** for a routine such as “Read before bed,” or choose **Note** to save a thought. Press **Enter** to save. Reopen Quick capture anytime with the **+** in the topbar or **Alt + Shift + C**.

On the [hosted desktop](https://koritsu-os.vercel.app), select **Create an account** and choose a username and password. Keep the password somewhere safe. Username accounts have no email recovery. In a local installation, your profile belongs to this browser profile and site address. Signing in requires localhost or HTTPS.

## The desktop

<table>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/clockwork.webp"><img src="docs/media/clockwork.webp" alt="Clockwork Orbital lock screen with the clock rings and Aster’s sign-in form"></a><br><sub><b>Lock screen.</b> Use the lock beside the topbar clock. Sign back in to resume the windows and drafts in this tab.</sub></td>
    <td width="50%" valign="top"><a href="docs/media/tiled-desk.webp"><img src="docs/media/tiled-desk.webp" alt="Tasks and People open side by side on one tiled desk"></a><br><sub><b>Tiled desk.</b> Keep a task list and contact cards side by side while you plan follow-ups.</sub></td>
  </tr>
</table>

| To… | Use… |
| --- | --- |
| Find an app or record | Press **Ctrl + K** (**⌘ + K** on Mac), type a name, and press **Enter** on a result. The launcher also searches saved weekly reviews. |
| Open apps together | Choose **Applications → Open multiple apps…**, select the apps, then **Open together**. Tiled mode divides the room between them. When they need more space, use the numbered desks or the dock. |
| Give one app the whole page | Double-click its title bar or press **Alt + Shift + F**. Move the pointer toward the bottom to reveal the dock. Choose **Restore window** to return to the desk. |
| Move or resize a window | Switch **Tiled** to **Floating** in the topbar. Drag the title bar to move the window or its lower-right grip to resize it. |
| Save a working arrangement | Choose **Applications → Desk layouts**, name the visible arrangement, and save it. Restoring it brings back the windows, positions, and active app. |

You can keep **nine windows** open across all desks. Each Terminal session and minimized window uses one slot. Close a window to free its slot.

### Appearance and widgets

Select the palette name in the topbar to choose a still wallpaper or one of four anime video loops. Enable **Match wallpaper** to apply its colors to the desktop and apps. Live wallpaper pauses when an app fills the page, the browser tab is hidden, or reduced motion is enabled.

Choose **Widgets** beside the desktop clock to show **Quick capture**, **Focus tasks**, **Day plan**, **Daily habits**, or **Follow-ups**. Select **+ Quick capture** to open the form and choose what to save. Right-click the desktop and choose **Move & resize widgets**. Drag a widget to move it or drag an edge or corner to resize it, then select **Done**. Phone and desktop layouts are saved separately.

Open **Settings** from the topbar or with **Alt + Shift + S**. **Profile & login** lets you choose Clockwork Orbital, Studio Clock, or Wallpaper Horizon. **Key map** lists the keyboard controls, including shortcuts for windows and widgets.

## Plan your day

![Day Plan showing three Big Rocks, a linked task, steady energy, day notes, and time blocks for a trail guide and a follow-up call](docs/media/day-plan.webp)

1. **Choose an outcome.** In **Day Plan**, select a date, then **Big Rocks → Add outcome**. You have three slots per day. If yesterday has unfinished outcomes, **Carry over unfinished** copies as many as fit and keeps the earlier day intact.
2. **Give it a next action.** Select **Create task** beside an outcome, set the due date and priority, and write the next action. After saving, **Open task** takes you back to it. Notes offer the same conversion.
3. **Make room for it.** In **Tasks**, use the calendar button beside the task to propose a 30-minute block. Adjust the time, then save. If it overlaps another block, choose the next free time or keep both.
4. **Record your capacity.** In **Day details → Edit**, choose an energy level and add a short note. “Keep the morning free for the trail guide” gives the schedule context when you return to it.

| App | What to do there |
| --- | --- |
| **Overview** | See today’s outcomes, focus tasks, habits, and upcoming follow-ups together. |
| **Habits** | Give a habit an **Anchor** (“after lunch”), a **Full** version (“walk for 20 minutes”), and a **Min** version (“walk one lap”). Choose a date to log either version. Both count toward the streak. |
| **Goals** | Set a target and unit, then update progress as you go. |
| **Projects** | Track status and a due date. Use the optional **Next step** for the action that moves the project forward. |
| **People** | Set a follow-up cadence on a contact card. After **Mark contacted**, accept the suggested next date, choose another, or skip it. |
| **Notes** | Keep an idea or meeting note, then use **Create task** when it calls for action. The original note stays linked. |
| **Review** | Compare the week’s **Full** and **Min** habit totals and write a reflection. Fields save drafts as you type. Select text in **What matters next week?** and choose **Create task** to act on it. |

### Follow up with a client

1. Choose **Quick capture** (the **+** in the topbar), select **Client follow-up**, and type **Send Anya the revised quote on Friday**. Check the suggested contact and date, add the last conversation note if you have one, and select **Capture**. You can create Anya here or start from **Add follow-up** on an existing People card.
2. Open **Day Plan** and select Friday. The promise and Anya’s last conversation appear together, even on a day with no time blocks. **Snooze** changes the follow-up date. **Schedule** reserves a time block you can edit separately.
3. After sending the quote yourself, choose **Mark sent**. People, Tasks, and Day Plan now show **Waiting on Anya**. Choose **Record reply** when she responds. Her card keeps the closed follow-up, and Tasks counts it as completed.


## Agent Manager

Open **Agent Manager** from the dock. **Chat** starts with Koritsu local and works offline once the app is loaded. “I have a meeting tomorrow” adds a date-only Day Plan entry. “Schedule a team meeting tomorrow at 3pm for 45 minutes” reserves that time and checks for overlaps. Open the result to edit it. **Activity** links back to the organizer records changed in this chat.

| Try saying | What happens |
| --- | --- |
| Add task: buy groceries tomorrow | Adds a task with a due date. |
| Add habit Read before bed | Creates the habit. “Log habit Read before bed Min” records a minimum check-in. |
| Add note: Packing list | Saves a note. You can also add contacts, goals and projects. |
| Show my calendar tomorrow | Lists tomorrow’s local Day Plan entries. |
| Big rock: Finish the first draft | Adds a daily outcome. “Day note: …” and “Weekly review: …” also work. |

In **Agent Manager → Connections**, expand OpenAI, Claude or Gemini, follow **Get an API key** to the provider, and paste your key into Koritsu. Choose **Find models** to see chat model suggestions available with that key, or enter a model ID yourself. Select **Connect**, then choose the provider below the chat box. Model lookup sends no conversation. A chat request sends your message and up to six recent messages with that provider. You can review suggested changes before applying them.

- **Google Calendar.** Authorize Calendar, then ask “Show my Google Calendar tomorrow.” Send a Day Plan entry to the primary calendar, or turn on automatic copying of new meetings from chat while Agent Manager is open. A date-only meeting appears as a free, all-day event.
- **Todoist and TickTick.** Connect a Todoist personal API token or authorize TickTick. Choose a task to send a copy. Ask “Show my Todoist tasks” or “Show my TickTick tasks in Personal.” TickTick uses the project you select.
- **Google Keep.** Individuals can import text and checklist JSON files from Google Takeout. The live listing and note creation options require API access permitted by a managed Google Workspace organization. Account eligibility and administrator approval apply.
- **Privacy & data.** In Settings, export or restore your workspace, download or clear the current tab’s chat, disconnect providers, or erase organizer records using your local password. A public copy of the privacy policy is available at `/privacy/`. Cloud API accounts are separate from desktop login.

### Enable online connections

Development and preview servers include the connector. For Google and TickTick, copy `.env.example` to `.env`, register a web OAuth app with the provider, and enter its client ID and secret. Enable Google Calendar API and, for eligible managed accounts, Google Keep API in the Google Cloud project. Register the exact callback URL, for example `http://127.0.0.1:5173/api/agent/callback`. Open Koritsu at that same origin and restart the server after changing configuration. Users enter their own AI keys and Todoist tokens in Connections.

Vercel serves the live desktop and forwards `/api/agent/` to Render. Render runs a single Node service with `node server/start.ts`, uses the host-provided `PORT`, and exposes `/healthz`. Set `KORITSU_ORIGIN` to the exact Vercel origin. Connections expire within eight hours or when the connector restarts.

For hosted accounts on your own installation, apply [the account migration](supabase/migrations/202611270001_accounts.sql) to a Supabase project before enabling username signup. The database restricts password identities to the app's internal username domain. In Supabase Auth, set the site URL to your frontend, enable password signup and automatic confirmation, and set a minimum password length of eight. Set the project URL and **publishable** key in the frontend and backend variables shown in [.env.example](.env.example). Google sign-in appears when you enable the Google provider in Supabase with a web OAuth client and register the callback URL shown there.

[Google Calendar](https://developers.google.com/workspace/calendar/api/guides/create-events) · [Google Keep API](https://developers.google.com/workspace/keep/api/guides) · [Todoist API](https://developer.todoist.com/api/v1/) · [TickTick developer portal](https://developer.ticktick.com/) · [OpenAI API](https://developers.openai.com/api/docs/quickstart) · [Claude API](https://platform.claude.com/docs/en/api/messages/create) · [Gemini API](https://ai.google.dev/gemini-api/docs/text-generation)

## Terminal

Open **Terminal** from the dock. Enter these commands at the Koritsu prompt. Dates accept `today`, `tomorrow`, or a calendar date such as `2027-01-15`.

```text
todo "Send the map to Maya" -due tomorrow -priority high
agenda -date tomorrow
check "Morning walk" -level min
desk -summary
```

![Terminal with today's agenda and inline flag choices for a new task](docs/media/terminal.webp)

Type a space after a task title to see its flags. **Alt + ↑ / ↓** cycles through choices. **Tab** or **→** accepts a suggestion at the end of the input. Run `help todo` for a command example, or open **Settings → Command reference** to browse commands and flags.

Select **+** beside the Terminal window name to start another session. Each session keeps its own input, output, and history. `clear` leaves the desk summary and command recall available. `whoami` shows the current profile. To change the login screen from Terminal, run `sudo settings -login studio` and enter your password in the separate prompt.

## Back up and restore

Open **Applications → Workspace backup** to see where records live and when this device last requested an export. Choose **Export workspace** to download a JSON file. It includes organizer records, reviews and their drafts, appearance settings, widgets, and window layouts.

To use the same records on another device, choose **Settings → Privacy & data → Save online copy** on the hosted desktop. Sign in on the other device and choose **Restore online copy**. Each save replaces the previous online copy. You can also transfer a file with **Workspace backup → Import workspace**. Check the record and review counts before restoring. Downloaded backups contain readable records. Login credentials and Terminal transcripts are excluded.

## Development

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm test` | Run the workspace, planning, and profile tests. |
| `npm run typecheck` | Check TypeScript across the project, with stricter checks on core modules. |
| `npm run build` | Type-check and build the static site, including direct entry pages for every app and the public privacy policy. |
| `npm run preview` | Serve the generated build locally. |
| `npm run format` | Format TypeScript sources and tests. |

To deploy, serve the contents of `dist/` at the root of an HTTPS site. The browser entry is [src/main.ts](src/main.ts). Workspace storage and planning live in [core](src/core/), windows and widgets in [desktop](src/desktop/), screens in [apps](src/apps/), and account, appearance, review, settings, and Terminal in [features](src/features/).

### Credits

Ryoku inspired the desktop styling and clock screen. Wallpaper source credits and license notices are bundled with the artwork. [Artwork collections](public/assets/) · [Anime loop credits](public/assets/anime/CREDITS.txt)
