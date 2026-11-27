# Koritsu OS

A Ryoku-inspired personal organizer that runs in the browser. The dock opens Overview, Day Plan, Tasks, Habits, Goals, Projects, People, Notes, Review, and Terminal. Settings sits beside the topbar clock. Each app has its own address and supports browser tabs and history.

## Run locally

With Node.js installed, run `npm run dev` and open [localhost:5173](http://localhost:5173). The app has no package dependencies. For a static build, run `npm run build` and serve the generated `dist` folder from the root of a site.

## Workspace

On first launch, create a local username and password. The login starts with **Clockwork Orbital**, a browser interpretation of Ryoku’s rotating clock rings. Choose **Settings → Profile & login** to change your display name or select **Studio Clock** or **Wallpaper Horizon**. Horizon uses your selected wallpaper’s still frame. [Ryoku clock reference](https://github.com/Ryoku-dev/ryoku/tree/0bf11741b22f69f22ad2733025671c7d0a5e1a47/ryoku/lockscreen/qylock/themes/clockwork/orbital)

Type `lock`, use **Alt + Shift + K**, or choose **Lock desktop** from the workspace menu to lock this tab. Signing back in resumes its windows and drafts. The account belongs to this browser profile and site address. Login requires localhost or HTTPS. Workspace records and exported backups remain unencrypted. Your password verifier stays in browser storage and is excluded from backups.

New browser profiles start with editable sample entries. Entries and themes are saved to this browser profile for the current site address. Tabs at the same address share changes. Each Terminal window keeps its own command history and unfinished input for the browser tab.

Open an app from the dock or use Ctrl/Cmd + K for the launcher. Each desktop supports nine open windows across its desks, including minimized apps and individual Terminal sessions. In Tiled mode, windows share a grid when space permits. On smaller screens use the numbered desks above the windows or the dock to switch between open apps. Each app keeps its draft and scroll position when you switch desks.

In Floating mode, drag a title bar to move a window or its lower-right grip to resize it. With a title bar focused, use the arrow keys to move and Shift + arrows to resize. Double-click a title bar to open the app as a page. Use Restore window to return. Minimizing keeps a window available in the dock. Closing it frees a slot. Show Desktop reveals the wallpaper and widgets.

Open Appearance with the palette button in the top bar. Select one of four anime video loops or a static wallpaper from Ryoku’s collection. Olive Dusk is the original mountain scene shown in Overview. Turn on **Match wallpaper** to use the selected wallpaper’s palette throughout the desktop and apps. The videos are bundled locally and play muted on a loop. Playback pauses when your device requests reduced motion, the desktop is covered by a full-page app, or the browser tab is in the background. [Anime loop sources](assets/anime/CREDITS.txt) · [Ryoku wallpaper sources](assets/ryoku/CREDITS.txt)

## Search, reviews and backup

Choose **Applications → Desk layouts** to name the visible apps on your current desk. Restoring a layout brings back its window positions, active app, layout mode, and individual Terminal windows. Other running apps are minimized with their drafts intact. If the layout needs more than nine open windows, the launcher shows how many to close first. Saved desks are included in workspace backups.

The Applications launcher searches app names, organizer records and saved weekly reviews. Use Ctrl/Cmd + K, type a name or phrase, then press Enter to open the first match. Use the up and down arrows to choose a different result.

In Weekly Review, each reflection field saves a draft for its week as you type. **Save review** finishes the reflection. Select text in **What matters next week?** and choose **Create task** to turn it into an editable task. With no selection, the whole field is used.

The calendar button on a task proposes an editable 30-minute Day Plan block. Select **Open task** on the block to return to the original task. Day Plan and Terminal both check new or rescheduled blocks for overlaps. You can move the block to the next free time or keep both appointments.

In People, set a follow-up cadence on the contact card’s edit form. After recording contact, accept its suggested date, pick another date, or skip this follow-up. Terminal’s `contact` uses the saved cadence and accepts an explicit date with `-due`.

Record editors preserve changes saved in other windows. If both windows change the same field, choose which value to keep before saving.

Choose **Applications → Workspace backup** to download or restore a JSON file. It includes organizer records, saved reviews and drafts, wallpaper and theme settings, widgets, phone and desktop widget layouts, and open windows across desks. Restoring previews the record count before replacing the current workspace. Terminal transcripts stay local to their browser tab.

## Desktop widgets

In **Focus tasks**, select a title to edit the task or its checkbox to complete it. The completion message offers **Undo** for ten seconds.

Right-click the desktop or an app window to open the workspace menu. Choose **Move & resize widgets**, **Choose widgets**, **Change wallpaper & theme**, **Switch window layout**, or **Settings**. Shift + F10 opens the same menu from the keyboard.

Settings is available from the topbar, the launcher, or Alt + Shift + S. Its **Workspace** section opens appearance, widgets, and backup controls. **Key map** lists desktop, window, widget, and Terminal shortcuts. **Command reference** searches commands, flags, descriptions, and examples.

Open **Widgets** beside the clock to choose Focus tasks, Day plan, Daily habits, or Follow-ups. Use **Move & resize widgets** to move any widget, including the clock. Drag any edge or corner to resize. With a widget focused, arrow keys move it, Shift + arrows resize it, and Alt uses one-pixel steps. Select **Done** to interact with the widgets again. Phone and desktop arrangements are saved separately. **Reset layout** restores the starting positions and sizes for the current screen type.

## Terminal

`whoami` shows your username, display name, desktop home, host, and login style. Type `sudo settings` to list available settings. Use `sudo settings -login studio`, `sudo settings -theme olive`, or `sudo settings -name "Aster Ray"` to change a preference. The masked password prompt appears separately from the command history. Inline suggestions also cover `-wallpaper`, `-motion`, and `-match`.

When a name matches several records, Terminal lists their details. Use the arrow keys and Enter, or tap a record to continue. Escape returns to the command.

After a command’s title or search text, type a space to see its available flags. For example, `todo "Pay rent" ` offers `-due`, `-priority`, `-tag`, and `-details`. Type a dash to narrow the list. Click a choice, or cycle with Alt + Up/Down and accept with Tab or Right Arrow. Flags with known values, such as priority and project status, offer those choices next.

Select **+** beside the Terminal name to open another shell. Use the numbered Terminal dock icon to switch between sessions. Each session keeps its own output, draft, and command history. `clear` clears the output while retaining the desk summary and command recall.

```sh
todo "Pay rent" -due tomorrow -priority high -tag Finance
block "Study" -due today -start 14:00 -end 15:00
check "Morning walk"
cd people
desk -summary
help
```

Use `help` for the command list or `help <command>` for an example. Try `agenda -date tomorrow`, `find "reading" -in notes`, `show tasks "Finish the project brief"`, `reschedule "Pay rent" -due tomorrow`, `reopen "Pay rent"`, or `history`.

Use `overdue` to find late tasks, `followups -days 14` to see contacts due, and `contact "Maya Chen" -due tomorrow` to record a conversation and schedule the next one. Use `progress` for goals, `status` for projects, and `append` for notes. As you type, the prompt previews command names, flags, app names, and matching arguments from this session’s history. Press Tab or Right Arrow at the end of the input, or tap the suggested text, to accept it. Enter runs the text in the input. Ctrl + L clears the visible output and preserves the input. Search a session’s command history with `history -find "text"`.
