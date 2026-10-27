# boormarks-manager
boormarks manager

## Session viewer

Use **Edit Session** in the extension popup to open the session viewer in a new
tab. It loads the saved session from extension storage when available, falling
back to `src/BookingsManager.App/session-example.json`. Each window appears as a
collapsible card, with one link row per tab. The page shows two synchronized
copies of the session tree in side-by-side panes with independent scrolling and
card collapse state. **Save** overwrites the active session storage key, and
**Save As** creates a separate copy under a unique key.
**Bookmark** saves each window's links in order, creating a separate dated
bookmark folder for each window.
Each pane has icon-only **Collapse all** and **Open all** controls in its
upper-right corner, plus a button to add an empty window with a unique
automatically generated name; their tooltips describe each action.
Use the pencil button in a window card heading to rename the window; the new
name is synchronized across both panes.
Use the bookmark button to save all links from a window under
`Bookmarks bar/yyyy/MM/yyyy-MM-dd-xxxxxxx`; missing folders are created
automatically.
YouTube links also have a download button that sends the URL to the local
Hitomi Downloader API at `http://localhost:6975`. The downloader must be
running and expose the `/download` endpoint.
If Chrome reports that the Bookmarks API is unavailable, reload the extension
at `chrome://extensions` and grant the `bookmarks` permission.
Use the trash button to remove a window. Empty windows are deleted immediately;
windows that contain links require confirmation in the custom dialog.
Drag link rows to reorder them within a card, move them between cards, or drop
them in the empty space at the end of a card. Use the remove button at the end
of a link row to delete that link. Changes are kept in the viewer's in-memory
data while the tab remains open.

The viewer renderer, `renderSessionData(data)`, accepts a session object with
`session_name`, `datetime_stamp`, and a `windows` array. Each window can provide
a `name` and a `tabs` array; each tab can provide a `title` and `url`.
