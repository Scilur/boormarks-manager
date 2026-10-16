# boormarks-manager
boormarks manager

## Session viewer

Use **Edit Session** in the extension popup to open the session viewer in a new
tab. It loads `src/BookingsManager.App/session-example.json` and displays each
window as a collapsible card, with one link row per tab.
Drag link rows to reorder them within a card, move them between cards, or drop
them in the empty space at the end of a card. Use the remove button at the end
of a link row to delete that link. Changes are kept in the viewer's in-memory
data while the tab remains open.

The viewer renderer, `renderSessionData(data, container)`, accepts an array of
objects with an optional `windowId` and a `tabs` array. Each tab can provide a
`title` and `url`, so the same renderer can display other session data in this
format.
