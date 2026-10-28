let sessionData = [];
let draggedTab = null;
let currentDropTarget = null;
let pendingWindowDeleteIndex = null;
let queuedDownloadUrls = new Set();
let bookmarkTreeRequestId = 0;
const BOOKMARK_TREE_STATE_STORAGE_KEY = "bookmarkTreeExpandedPaths";
const initializedDropContainers = new WeakSet();

function getSessionContainers() {
  return [
    document.getElementById("sessionContentLeft"),
    document.getElementById("sessionContentRight")
  ].filter(Boolean);
}

function renderSessionData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)
      || !Array.isArray(data.windows)) {
    throw new TypeError("Session data must be an object with a windows array.");
  }

  sessionData = data;
  renderSessionMetadata(data);
  renderAllSessionViews();
}

function renderSessionMetadata(data) {
  const title = document.getElementById("sessionTitle");
  if (title) {
    title.textContent = data.session_name || "Session";
  }

  const timestamp = document.getElementById("sessionTimestamp");
  if (timestamp) {
    const date = new Date(data.datetime_stamp);
    timestamp.textContent = Number.isNaN(date.getTime())
      ? (data.datetime_stamp || "")
      : date.toLocaleString();
  }
}

function renderSessionView(data, container, openStates = []) {
  initializeDragAndDrop(container);
  container.replaceChildren();

  if (data.windows.length === 0) {
    container.append(createMessage("No session windows found."));
    return;
  }

  data.windows.forEach((session, index) => {
    const card = document.createElement("details");
    card.className = "session-card";
    card.open = openStates[index] ?? true;

    const heading = document.createElement("summary");
    const windowLabel = session?.name || `Window ${index + 1}`;
    const tabs = Array.isArray(session?.tabs) ? session.tabs : [];
    const title = document.createElement("span");
    title.className = "session-card-title";
    title.textContent = windowLabel;
    heading.append(title);

    const tabCount = document.createElement("span");
    tabCount.className = "session-card-tab-count";
    tabCount.textContent = `(${tabs.length} tabs)`;
    heading.append(tabCount);

    const actions = document.createElement("span");
    actions.className = "session-window-actions";

    const bookmarkButton = document.createElement("button");
    bookmarkButton.className = "session-window-bookmark";
    bookmarkButton.type = "button";
    bookmarkButton.dataset.sessionIndex = index;
    bookmarkButton.setAttribute("aria-label", `Bookmark ${windowLabel}`);
    bookmarkButton.title = "Bookmark window";
    bookmarkButton.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h9v11l-4.5-3-4.5 3v-11Z"></path></svg>';
    actions.append(bookmarkButton);

    const renameButton = document.createElement("button");
    renameButton.className = "session-window-rename";
    renameButton.type = "button";
    renameButton.dataset.sessionIndex = index;
    renameButton.setAttribute("aria-label", `Rename ${windowLabel}`);
    renameButton.title = "Rename window";
    renameButton.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m11.5 2.5 2 2M2 14l3.5-.8L13.7 5a1.4 1.4 0 0 0-2-2L3.5 11.2 2 14Z"></path></svg>';
    actions.append(renameButton);

    const deleteButton = document.createElement("button");
    deleteButton.className = "session-window-delete";
    deleteButton.type = "button";
    deleteButton.dataset.sessionIndex = index;
    deleteButton.setAttribute("aria-label", `Delete ${windowLabel}`);
    deleteButton.title = "Delete window";
    deleteButton.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4m2.5 0-.7 9H4.2l-.7-9M6.5 6.5v4m3-4v4"></path></svg>';
    actions.append(deleteButton);
    heading.append(actions);
    card.append(heading);

    const cardContent = document.createElement("div");
    cardContent.className = "session-card-content";
    cardContent.dataset.sessionIndex = index;
    if (tabs.length === 0) {
      cardContent.append(createMessage("No tabs in this window."));
    } else {
      tabs.forEach((tab, tabIndex) => {
        cardContent.append(createTabItem(tab, index, tabIndex));
      });
    }

    card.append(cardContent);
    container.append(card);
  });
}

function initializeCardControls() {
  const dialog = document.getElementById("deleteWindowDialog");
  dialog?.addEventListener("close", () => {
    if (dialog.returnValue === "delete" && pendingWindowDeleteIndex !== null) {
      deleteWindow(pendingWindowDeleteIndex);
    }
    pendingWindowDeleteIndex = null;
  });

  document.querySelectorAll(".session-pane").forEach((pane) => {
    pane.addEventListener("click", (event) => {
      const button = event.target.closest(".session-pane-control");
      if (!button || !pane.contains(button)) {
        return;
      }

      if (button.dataset.action === "add-window") {
        addWindow();
        return;
      }

      const shouldOpen = button.dataset.action === "open-all";
      pane.querySelectorAll(".session-card").forEach((card) => {
        card.open = shouldOpen;
      });
    });
  });
}

function initializeSaveControls() {
  document.getElementById("btnBookmarkAll")?.addEventListener("click", () => {
    bookmarkAllWindows();
  });
  document.getElementById("btnSaveSession")?.addEventListener("click", () => {
    saveSession(false);
  });
  document.getElementById("btnSaveSessionAs")?.addEventListener("click", () => {
    saveSession(true);
  });
}

function initializeRightPaneModeControls() {
  const controls = document.querySelector(".session-mode-toolbar");
  controls?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-right-pane-mode]");
    if (!button || !controls.contains(button)) {
      return;
    }

    setRightPaneMode(button.dataset.rightPaneMode);
    if (button.dataset.rightPaneMode === "bookmarks") {
      loadBookmarkFolderTree();
    }
  });
}

function setRightPaneMode(mode) {
  if (!["empty", "session", "bookmarks"].includes(mode)) {
    return;
  }

  const panes = document.querySelector(".session-panes");
  const rightPane = document.getElementById("rightSessionPane");
  const sessionContent = document.getElementById("sessionContentRight");
  const bookmarksContent = document.getElementById("bookmarksContentRight");
  if (!panes || !rightPane || !sessionContent || !bookmarksContent) {
    return;
  }

  if (mode !== "bookmarks") {
    bookmarkTreeRequestId += 1;
  }

  panes.dataset.rightPaneMode = mode;
  rightPane.dataset.contentMode = mode;
  sessionContent.hidden = mode === "bookmarks";
  bookmarksContent.hidden = mode !== "bookmarks";

  document.querySelectorAll(".session-mode-button").forEach((button) => {
    const isActive = button.dataset.rightPaneMode === mode;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

async function loadBookmarkFolderTree() {
  const container = document.getElementById("bookmarksContentRight");
  if (!container) {
    return;
  }

  const requestId = ++bookmarkTreeRequestId;
  container.replaceChildren(createMessage("Loading bookmark folders..."));
  try {
    if (!DRE?.BookmarkRepository?.getSubfolderTree) {
      throw new Error("Bookmark repository is unavailable.");
    }

    const subfolders = await DRE.BookmarkRepository.getSubfolderTree("Bookmarks bar\\");
    if (requestId !== bookmarkTreeRequestId) {
      return;
    }

    const storedTreeState = await chrome.storage.local.get(BOOKMARK_TREE_STATE_STORAGE_KEY);
    if (requestId !== bookmarkTreeRequestId) {
      return;
    }
    const expandedFolderPaths = Array.isArray(storedTreeState[BOOKMARK_TREE_STATE_STORAGE_KEY])
      ? new Set(storedTreeState[BOOKMARK_TREE_STATE_STORAGE_KEY])
      : null;

    const rootList = document.createElement("ul");
    rootList.className = "bookmark-folder-list bookmark-folder-tree";
    rootList.setAttribute("aria-label", "Bookmarks folders");
    rootList.append(
      createBookmarkFolderNode(
        "Bookmarks bar",
        "Bookmarks bar\\",
        "",
        subfolders,
        expandedFolderPaths
      )
    );
    const actions = document.createElement("div");
    actions.className = "bookmark-tree-actions";
    const saveStateButton = document.createElement("button");
    saveStateButton.className = "bookmark-tree-save-button";
    saveStateButton.type = "button";
    saveStateButton.textContent = "Save Tree State";
    saveStateButton.addEventListener("click", async () => {
      saveStateButton.disabled = true;
      try {
        const expandedPaths = Array.from(
          treeCard.querySelectorAll(".bookmark-folder-details[open] > summary .bookmark-folder-name"),
          (folderName) => folderName.dataset.bookmarkPath
        );
        await chrome.storage.local.set({
          [BOOKMARK_TREE_STATE_STORAGE_KEY]: expandedPaths
        });
        setSaveStatus("Bookmark tree state saved.");
      } catch (error) {
        console.error("Failed to save bookmark tree state:", error);
        setSaveStatus(`Failed to save bookmark tree state: ${error.message}`, true);
      } finally {
        saveStateButton.disabled = false;
      }
    });
    actions.append(saveStateButton);
    const treeCard = document.createElement("div");
    treeCard.className = "bookmark-tree-card";
    treeCard.append(rootList);
    container.replaceChildren(actions, treeCard);
  } catch (error) {
    if (requestId !== bookmarkTreeRequestId) {
      return;
    }
    console.error("Failed to load bookmark folders:", error);
    container.replaceChildren(
      createMessage(`Failed to load bookmark folders: ${error.message}`, true)
    );
  }
}

function createBookmarkFolderNode(
  name,
  path,
  parentPath,
  subfolders,
  expandedFolderPaths = null
) {
  const item = document.createElement("li");
  item.className = "bookmark-folder-node";

  const folderTarget = document.createElement("span");
  folderTarget.className = "bookmark-folder-target";
  folderTarget.dataset.bookmarkPath = path;
  folderTarget.dataset.bookmarkParentPath = parentPath;
  folderTarget.textContent = name;

  if (subfolders.length === 0) {
    item.append(folderTarget);
    return item;
  }

  const details = document.createElement("details");
  details.className = "bookmark-folder-details";
  details.open = expandedFolderPaths
    ? expandedFolderPaths.has(path)
    : parentPath === "";
  const summary = document.createElement("summary");
  const toggle = document.createElement("span");
  toggle.className = "bookmark-folder-toggle";
  toggle.setAttribute("aria-hidden", "true");
  folderTarget.classList.add("bookmark-folder-name");
  summary.append(toggle, folderTarget);
  summary.addEventListener("click", (event) => {
    event.preventDefault();
    if (event.target.closest(".bookmark-folder-toggle, .bookmark-folder-name")) {
      details.open = !details.open;
    }
  });
  summary.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      details.open = !details.open;
    }
  });
  details.append(summary);

  const childList = document.createElement("ul");
  childList.className = "bookmark-folder-list";
  subfolders.forEach((folder) => {
    const childPath = `${folder.parentPath}${folder.name}\\`;
    childList.append(
      createBookmarkFolderNode(
        folder.name,
        childPath,
        folder.parentPath,
        folder.subfolders,
        expandedFolderPaths
      )
    );
  });
  details.append(childList);
  item.append(details);
  return item;
}

async function saveSession(saveAs) {
  const status = document.getElementById("sessionSaveStatus");
  if (!DRE?.SessionRepository) {
    setSaveStatus("Session storage is unavailable.", true);
    return;
  }

  try {
    if (status) {
      status.textContent = saveAs ? "Saving a copy..." : "Saving...";
      status.classList.remove("is-error");
    }
    if (saveAs) {
      await DRE.SessionRepository.saveAs(sessionData);
      setSaveStatus("Session copy saved.");
    } else {
      await DRE.SessionRepository.save(sessionData);
      setSaveStatus("Session saved.");
    }
  } catch (error) {
    console.error("Failed to save session:", error);
    setSaveStatus(`Failed to save session: ${error.message}`, true);
  }
}

function setSaveStatus(message, isError = false) {
  const status = document.getElementById("sessionSaveStatus");
  if (!status) {
    return;
  }

  status.textContent = message;
  status.classList.toggle("is-error", isError);
}

function addWindow() {
  const existingNames = new Set(
    sessionData.windows.map((sessionWindow) => sessionWindow.name?.trim().toLocaleLowerCase())
  );
  const baseName = "New window";
  let name = baseName;
  let suffix = 2;

  while (existingNames.has(name.toLocaleLowerCase())) {
    name = `${baseName} (${suffix})`;
    suffix += 1;
  }

  sessionData.windows.push({ name, tabs: [] });
  renderAllSessionViews();
}

function renameWindow(sessionIndex) {
  const sessionWindow = sessionData.windows[sessionIndex];
  if (!sessionWindow) {
    return;
  }

  const currentName = sessionWindow.name || `Window ${sessionIndex + 1}`;
  const newName = window.prompt("Enter a name for this window:", currentName);
  if (newName === null) {
    return;
  }

  const trimmedName = newName.trim();
  if (!trimmedName) {
    return;
  }

  sessionWindow.name = trimmedName;
  renderAllSessionViews();
}

function requestDeleteWindow(sessionIndex) {
  const sessionWindow = sessionData.windows[sessionIndex];
  if (!sessionWindow) {
    return;
  }

  const tabs = Array.isArray(sessionWindow.tabs) ? sessionWindow.tabs : [];
  if (tabs.length === 0) {
    deleteWindow(sessionIndex);
    return;
  }

  const dialog = document.getElementById("deleteWindowDialog");
  const message = document.getElementById("deleteWindowMessage");
  if (!dialog || !message) {
    throw new Error("Window delete confirmation dialog is unavailable.");
  }

  pendingWindowDeleteIndex = sessionIndex;
  message.textContent = "Are you sure you want delete the window?";
  dialog.returnValue = "";
  dialog.showModal();
}

function deleteWindow(sessionIndex) {
  if (!Number.isInteger(sessionIndex) || sessionIndex < 0 || sessionIndex >= sessionData.windows.length) {
    return;
  }

  sessionData.windows.splice(sessionIndex, 1);
  renderAllSessionViews();
}

function createTabItem(tab, sessionIndex, tabIndex) {
  const item = document.createElement("div");
  item.className = "session-tab-item";
  item.draggable = false;
  item.dataset.sessionIndex = sessionIndex;
  item.dataset.tabIndex = tabIndex;
  item.title = "Drag to reorder or move to another window";

  const title = typeof tab?.title === "string" && tab.title.length > 0
    ? tab.title
    : "(Untitled tab)";
  const url = typeof tab?.url === "string" ? tab.url : "";
  const safeUrl = getSafeTabUrl(url);

  const dragHandle = document.createElement("span");
  dragHandle.className = "session-tab-drag-handle";
  dragHandle.draggable = true;
  dragHandle.setAttribute("aria-label", "Drag link");
  dragHandle.textContent = "⠿";
  item.append(dragHandle);

  if (safeUrl) {
    const link = document.createElement("a");
    link.href = safeUrl;
    link.textContent = title;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.draggable = false;
    item.append(link);
  } else {
    const label = document.createElement("span");
    label.textContent = title;
    item.append(label);
  }

  if (isYouTubeUrl(url)) {
    const downloadButton = document.createElement("button");
    downloadButton.className = "session-tab-download";
    downloadButton.type = "button";
    downloadButton.dataset.url = url;
    downloadButton.disabled = queuedDownloadUrls.has(normalizeDownloadUrl(url));
    downloadButton.setAttribute("aria-label", `Send ${title} to Hitomi Downloader`);
    downloadButton.title = "Download with Hitomi Downloader";
    downloadButton.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v7m-3-3 3 3 3-3M3 11v2h10v-2"></path></svg>';
    item.append(downloadButton);

    const spinner = document.createElement("span");
    spinner.className = "session-tab-download-spinner";
    spinner.hidden = true;
    spinner.setAttribute("role", "status");
    spinner.setAttribute("aria-label", "Checking downloader");
    item.append(spinner);
  }

  const deleteButton = document.createElement("button");
  deleteButton.className = "session-tab-delete";
  deleteButton.type = "button";
  deleteButton.dataset.sessionIndex = sessionIndex;
  deleteButton.dataset.tabIndex = tabIndex;
  deleteButton.setAttribute("aria-label", `Delete ${title}`);
  deleteButton.title = "Delete link";
  deleteButton.textContent = "×";
  item.append(deleteButton);

  return item;
}

function isYouTubeUrl(value) {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    return (url.protocol === "https:" || url.protocol === "http:")
      && (hostname === "youtu.be"
        || hostname === "youtube.com"
        || hostname.endsWith(".youtube.com"));
  } catch {
    return false;
  }
}

async function downloadTab(button) {
  const url = button.dataset.url;
  if (!DRE?.SessionManager?.download || !DRE?.SessionManager?.getList) {
    setSaveStatus("Hitomi Downloader service is unavailable.", true);
    return;
  }

  button.disabled = true;
  const spinner = button.nextElementSibling;
  let shouldRemainDisabled = false;
  if (spinner) spinner.hidden = false;
  setSaveStatus("Sending video to Hitomi Downloader...");
  try {
    const queuedUrls = await DRE.SessionManager.getList();
    queuedDownloadUrls = new Set(queuedUrls.map(normalizeDownloadUrl));
    if (queuedDownloadUrls.has(normalizeDownloadUrl(url))) {
      shouldRemainDisabled = true;
      syncDownloadButtons();
      setSaveStatus("Video is already in the Hitomi Downloader list.");
      return;
    }

    await DRE.SessionManager.download(url);
    queuedDownloadUrls.add(normalizeDownloadUrl(url));
    shouldRemainDisabled = true;
    syncDownloadButtons();
    setSaveStatus("Video sent to Hitomi Downloader.");
  } catch (error) {
    console.error("Failed to send video to Hitomi Downloader:", error);
    setSaveStatus(`Failed to send video: ${error.message}`, true);
  } finally {
    if (spinner) spinner.hidden = true;
    button.disabled = shouldRemainDisabled;
  }
}

async function updateDownloadButtons() {
  if (!DRE?.SessionManager?.getList) {
    setSaveStatus("Hitomi Downloader service is unavailable.", true);
    return;
  }

  try {
    const queuedUrls = await DRE.SessionManager.getList();
    queuedDownloadUrls = new Set(queuedUrls.map(normalizeDownloadUrl));
    syncDownloadButtons();
  } catch (error) {
    console.error("Failed to load Hitomi Downloader list:", error);
    setSaveStatus(`Failed to check downloader list: ${error.message}`, true);
  }
}

function syncDownloadButtons() {
  document.querySelectorAll(".session-tab-download").forEach((button) => {
    button.disabled = queuedDownloadUrls.has(normalizeDownloadUrl(button.dataset.url));
  });
}

function normalizeDownloadUrl(value) {
  try {
    return new URL(value).href;
  } catch {
    return value;
  }
}

function initializeDragAndDrop(container) {
  if (initializedDropContainers.has(container)) {
    return;
  }
  initializedDropContainers.add(container);

  container.addEventListener("click", (event) => {
    const downloadButton = event.target.closest(".session-tab-download");
    if (downloadButton && container.contains(downloadButton)) {
      event.preventDefault();
      event.stopPropagation();
      downloadTab(downloadButton);
      return;
    }

    const bookmarkButton = event.target.closest(".session-window-bookmark");
    if (bookmarkButton && container.contains(bookmarkButton)) {
      event.preventDefault();
      event.stopPropagation();
      bookmarkWindow(Number(bookmarkButton.dataset.sessionIndex));
      return;
    }

    const renameButton = event.target.closest(".session-window-rename");
    if (renameButton && container.contains(renameButton)) {
      event.preventDefault();
      event.stopPropagation();
      renameWindow(Number(renameButton.dataset.sessionIndex));
      return;
    }

    const deleteWindowButton = event.target.closest(".session-window-delete");
    if (deleteWindowButton && container.contains(deleteWindowButton)) {
      event.preventDefault();
      event.stopPropagation();
      requestDeleteWindow(Number(deleteWindowButton.dataset.sessionIndex));
      return;
    }

    const button = event.target.closest(".session-tab-delete");
    if (!button || !container.contains(button)) {
      return;
    }

    event.preventDefault();
    removeTab({
      sessionIndex: Number(button.dataset.sessionIndex),
      tabIndex: Number(button.dataset.tabIndex)
    });
  });

  container.addEventListener("dragstart", (event) => {
    const handle = event.target.closest(".session-tab-drag-handle");
    const item = handle?.closest(".session-tab-item");
    if (!handle || !item || !container.contains(item)) {
      event.preventDefault();
      return;
    }

    draggedTab = {
      sessionIndex: Number(item.dataset.sessionIndex),
      tabIndex: Number(item.dataset.tabIndex)
    };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", "session-tab");
    item.classList.add("is-dragging");
  });

  container.addEventListener("dragover", (event) => {
    if (!draggedTab) {
      return;
    }

    const target = getDropTarget(event.target, container, event.clientY);
    if (!target) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setCurrentDropTarget(target.element, target.position);
  });

  container.addEventListener("drop", (event) => {
    if (!draggedTab) {
      return;
    }

    const target = getDropTarget(event.target, container, event.clientY);
    if (!target) {
      return;
    }

    event.preventDefault();
    moveTab(draggedTab, target);
    draggedTab = null;
    clearCurrentDropTarget();
  });

  container.addEventListener("dragend", () => {
    draggedTab = null;
    clearCurrentDropTarget();
  });
}

async function bookmarkWindow(sessionIndex) {
  const sessionWindow = sessionData.windows[sessionIndex];
  if (!sessionWindow) {
    return;
  }

  setSaveStatus("Saving window bookmarks...");
  try {
    const result = await saveWindowBookmarks(sessionWindow);
    setSaveStatus(`Saved ${result.bookmarkCount} bookmarks to ${result.path}.`);
  } catch (error) {
    console.error("Failed to save window bookmarks:", error);
    setSaveStatus(`Failed to save bookmarks: ${error.message}`, true);
  }
}

async function bookmarkAllWindows() {
  if (!DRE?.BookmarkRepository) {
    setSaveStatus("Bookmark service is unavailable.", true);
    return;
  }

  const button = document.getElementById("btnBookmarkAll");
  if (button?.disabled) {
    return;
  }
  if (button) {
    button.disabled = true;
  }

  let savedWindowCount = 0;
  try {
    for (const sessionWindow of sessionData.windows) {
      setSaveStatus(`Saving bookmarks for window ${savedWindowCount + 1} of ${sessionData.windows.length}...`);
      await saveWindowBookmarks(sessionWindow);
      savedWindowCount += 1;
    }
    setSaveStatus(`Saved bookmarks for all ${savedWindowCount} windows.`);
  } catch (error) {
    console.error("Failed to save bookmarks for all windows:", error);
    setSaveStatus(
      `Saved ${savedWindowCount} of ${sessionData.windows.length} windows. Failed: ${error.message}`,
      true
    );
  } finally {
    if (button) {
      button.disabled = false;
    }
  }
}

async function saveWindowBookmarks(sessionWindow) {
  if (!DRE?.BookmarkRepository) {
    throw new Error("Bookmark service is unavailable.");
  }

  return DRE.BookmarkRepository.saveWindow(sessionWindow);
}

function getDropTarget(target, container, clientY) {
  if (!(target instanceof Element)) {
    return null;
  }

  const card = target.closest(".session-card");
  if (!card || !container.contains(card)) {
    return null;
  }

  const cardContent = card.querySelector(".session-card-content");
  if (!cardContent) {
    return null;
  }

  const item = target.closest(".session-tab-item");
  const isTabTarget = item && cardContent.contains(item);
  const heading = target.closest("summary");
  const isHeadingTarget = heading && heading.parentElement === card;
  let insertAfter = false;
  if (isTabTarget) {
    const bounds = item.getBoundingClientRect();
    insertAfter = clientY >= bounds.top + bounds.height / 2;
  }
  return {
    sessionIndex: Number(cardContent.dataset.sessionIndex),
    tabIndex: isTabTarget
      ? Number(item.dataset.tabIndex) + Number(insertAfter)
      : null,
    element: isTabTarget ? item : (isHeadingTarget ? heading : cardContent),
    position: isTabTarget
      ? (insertAfter ? "drop-after" : "drop-before")
      : (isHeadingTarget ? "drop-header" : null)
  };
}

function moveTab(source, target) {
  const sourceTabs = sessionData.windows[source.sessionIndex]?.tabs;
  const destinationSession = sessionData.windows[target.sessionIndex];
  if (!Array.isArray(sourceTabs) || !destinationSession) {
    return;
  }

  if (!Array.isArray(destinationSession.tabs)) {
    destinationSession.tabs = [];
  }
  const destinationTabs = destinationSession.tabs;
  if (!Number.isInteger(source.tabIndex) || source.tabIndex < 0 || source.tabIndex >= sourceTabs.length) {
    return;
  }

  const [tab] = sourceTabs.splice(source.tabIndex, 1);
  let insertionIndex = target.tabIndex ?? destinationTabs.length;
  if (sourceTabs === destinationTabs && source.tabIndex < insertionIndex) {
    insertionIndex -= 1;
  }
  destinationTabs.splice(insertionIndex, 0, tab);

  renderAllSessionViews();
}

function removeTab(target) {
  const tabs = sessionData.windows[target.sessionIndex]?.tabs;
  if (!Array.isArray(tabs) || !Number.isInteger(target.tabIndex)
      || target.tabIndex < 0 || target.tabIndex >= tabs.length) {
    return;
  }

  tabs.splice(target.tabIndex, 1);
  renderAllSessionViews();
}

function renderAllSessionViews() {
  const containers = getSessionContainers();
  const viewStates = containers.map((container) => ({
    container,
    scrollTop: container.parentElement.scrollTop,
    openStates: Array.from(
      container.querySelectorAll(".session-card"),
      (card) => card.open
    )
  }));

  viewStates.forEach(({ container, openStates, scrollTop }) => {
    renderSessionView(sessionData, container, openStates);
    container.parentElement.scrollTop = scrollTop;
  });
}

function setCurrentDropTarget(target, position) {
  if (currentDropTarget?.element === target && currentDropTarget.position === position) {
    return;
  }

  clearCurrentDropTarget();
  currentDropTarget = { element: target, position };
  if (position) {
    currentDropTarget.element.classList.add(position);
  }
}

function clearCurrentDropTarget() {
  if (currentDropTarget?.position) {
    currentDropTarget.element.classList.remove(currentDropTarget.position);
  }
  currentDropTarget = null;
}

function getSafeTabUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:", "chrome:", "chrome-extension:"].includes(url.protocol)
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function createMessage(text, isError = false) {
  const message = document.createElement("p");
  message.className = isError
    ? "session-message session-message-error"
    : "session-message";
  message.textContent = text;
  return message;
}

async function loadExampleSession() {
  const containers = getSessionContainers();
  try {
    if (!DRE?.SessionRepository) {
      throw new Error("Session storage is unavailable.");
    }
    let data = await DRE.SessionRepository.load();
    if (!data || !Array.isArray(data.windows)) {
      const response = await fetch(chrome.runtime.getURL("session-example.json"));
      if (!response.ok) {
        throw new Error(`Could not load session data (${response.status}).`);
      }
      data = await response.json();
    }
    renderSessionData(data);
    await updateDownloadButtons();
  } catch (error) {
    console.error("Failed to load session data:", error);
    containers.forEach((container) => {
      container.replaceChildren(
        createMessage(`Failed to load session data: ${error.message}`, true)
      );
    });
  }
}

initializeCardControls();
initializeSaveControls();
initializeRightPaneModeControls();
loadExampleSession();
