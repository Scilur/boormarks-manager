var DRE = DRE || {};
DRE.BookmarkRepository = DRE.BookmarkRepository || {};

(function (context) {
  const SNAPSHOT_FOLDER_PATTERN = /^\d{4}-\d{2}-\d{2}-\d{7}$/;
  let saveQueue = Promise.resolve();

  function saveWindow(sessionWindow) {
    const operation = saveQueue.then(() => createWindowBookmarks(sessionWindow));
    saveQueue = operation.catch(() => {});
    return operation;
  }

  async function createWindowBookmarks(sessionWindow) {
    await ensureBookmarksPermission();
    if (!sessionWindow || !Array.isArray(sessionWindow.tabs)) {
      throw new TypeError("Window must contain a tabs array.");
    }

    const tabs = sessionWindow.tabs.map((tab) => {
      if (typeof tab?.url !== "string" || tab.url.length === 0) {
        throw new Error("Every tab must have a URL before it can be bookmarked.");
      }

      try {
        new URL(tab.url);
      } catch {
        throw new Error(`Invalid bookmark URL: ${tab.url}`);
      }

      return {
        title: typeof tab.title === "string" && tab.title.length > 0
          ? tab.title
          : tab.url,
        url: tab.url
      };
    });

    const bookmarksBar = await getBookmarksBar();
    const now = new Date();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const yearFolder = await ensureFolder(bookmarksBar.id, year);
    const destinationFolder = await ensureFolder(yearFolder.id, month);
    const folderName = await getNextSnapshotFolderName(destinationFolder.id, year, month, day);
    const snapshotFolder = await chrome.bookmarks.create({
      parentId: destinationFolder.id,
      title: folderName
    });

    for (const tab of tabs) {
      await chrome.bookmarks.create({
        parentId: snapshotFolder.id,
        title: tab.title,
        url: tab.url
      });
    }

    return {
      path: `Bookmarks bar\\${year}\\${month}\\${folderName}`,
      bookmarkCount: tabs.length
    };
  }

  async function ensureBookmarksPermission() {
    const reloadMessage = 'Reload the extension at chrome://extensions and grant the "bookmarks" permission.';
    if (typeof chrome === "undefined" || !chrome.bookmarks) {
      throw new Error(`Chrome Bookmarks API is unavailable. ${reloadMessage}`);
    }

    if (chrome.permissions
        && !(await chrome.permissions.contains({ permissions: ["bookmarks"] }))) {
      throw new Error(`The "bookmarks" permission has not been granted. ${reloadMessage}`);
    }
  }

  async function getBookmarksBar() {
    const [root] = await chrome.bookmarks.getTree();
    const roots = root?.children || [];
    const bookmarksBar = roots.find((node) => node.title === "Bookmarks bar")
      || roots.find((node) => node.id === "1");
    if (!bookmarksBar) {
      throw new Error("Could not find the Bookmarks bar folder.");
    }
    return bookmarksBar;
  }

  async function ensureFolder(parentId, title) {
    const children = await chrome.bookmarks.getChildren(parentId);
    const existing = children.find((node) => !node.url && node.title === title);
    if (existing) {
      return existing;
    }

    return chrome.bookmarks.create({ parentId, title });
  }

  async function getNextSnapshotFolderName(parentId, year, month, day) {
    const children = await chrome.bookmarks.getChildren(parentId);
    const datePrefix = `${year}-${month}-${day}-`;
    const candidates = children.filter((node) =>
      !node.url
      && node.title.startsWith(datePrefix)
      && SNAPSHOT_FOLDER_PATTERN.test(node.title)
    );

    let sequence = candidates.length + 1;
    let folderName = makeSnapshotFolderName(datePrefix, sequence);
    const existingNames = new Set(candidates.map((folder) => folder.title));
    while (existingNames.has(folderName)) {
      sequence += 1;
      folderName = makeSnapshotFolderName(datePrefix, sequence);
    }
    return folderName;
  }

  function makeSnapshotFolderName(datePrefix, sequence) {
    if (sequence > 9999999) {
      throw new Error("Maximum number of bookmark snapshots for today exceeded.");
    }
    return `${datePrefix}${String(sequence).padStart(7, "0")}`;
  }

  context.saveWindow = saveWindow;
})(DRE.BookmarkRepository);
