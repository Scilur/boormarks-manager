let sessionData = [];
let draggedTab = null;
let currentDropTarget = null;
const initializedDropContainers = new WeakSet();

function renderSessionData(data, container = document.getElementById("sessionContent"), openStates = []) {
  if (!Array.isArray(data)) {
    throw new TypeError("Session data must be an array.");
  }
  if (!container) {
    throw new Error("Session content container was not found.");
  }

  sessionData = data;
  initializeDragAndDrop(container);
  container.replaceChildren();

  if (data.length === 0) {
    container.append(createMessage("No session windows found."));
    return;
  }

  data.forEach((session, index) => {
    const card = document.createElement("details");
    card.className = "session-card";
    card.open = openStates[index] ?? true;

    const heading = document.createElement("summary");
    const windowLabel = session?.windowId == null
      ? `Window ${index + 1}`
      : `Window ${session.windowId}`;
    const tabs = Array.isArray(session?.tabs) ? session.tabs : [];
    heading.textContent = `${windowLabel} (${tabs.length} tabs)`;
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

function createTabItem(tab, sessionIndex, tabIndex) {
  const item = document.createElement("div");
  item.className = "session-tab-item";
  item.draggable = true;
  item.dataset.sessionIndex = sessionIndex;
  item.dataset.tabIndex = tabIndex;
  item.title = "Drag to reorder or move to another window";

  const title = typeof tab?.title === "string" && tab.title.length > 0
    ? tab.title
    : "(Untitled tab)";
  const url = typeof tab?.url === "string" ? tab.url : "";
  const safeUrl = getSafeTabUrl(url);

  if (safeUrl) {
    const link = document.createElement("a");
    link.href = safeUrl;
    link.textContent = title;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    item.append(link);
  } else {
    item.textContent = title;
  }

  return item;
}

function initializeDragAndDrop(container) {
  if (initializedDropContainers.has(container)) {
    return;
  }
  initializedDropContainers.add(container);

  container.addEventListener("dragstart", (event) => {
    const item = event.target.closest(".session-tab-item");
    if (!item || !container.contains(item)) {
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

    const target = getDropTarget(event.target, container);
    if (!target) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setCurrentDropTarget(target.element);
  });

  container.addEventListener("drop", (event) => {
    if (!draggedTab) {
      return;
    }

    const target = getDropTarget(event.target, container);
    if (!target) {
      return;
    }

    event.preventDefault();
    moveTab(draggedTab, target, container);
    draggedTab = null;
    clearCurrentDropTarget();
  });

  container.addEventListener("dragend", () => {
    draggedTab = null;
    clearCurrentDropTarget();
  });
}

function getDropTarget(target, container) {
  if (!(target instanceof Element)) {
    return null;
  }

  const cardContent = target.closest(".session-card-content");
  if (!cardContent || !container.contains(cardContent)) {
    return null;
  }

  const item = target.closest(".session-tab-item");
  return {
    sessionIndex: Number(cardContent.dataset.sessionIndex),
    tabIndex: item && cardContent.contains(item)
      ? Number(item.dataset.tabIndex)
      : null,
    element: item && cardContent.contains(item) ? item : cardContent
  };
}

function moveTab(source, target, container) {
  const sourceTabs = sessionData[source.sessionIndex]?.tabs;
  const destinationSession = sessionData[target.sessionIndex];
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

  const openStates = Array.from(
    container.querySelectorAll(".session-card"),
    (card) => card.open
  );
  renderSessionData(sessionData, container, openStates);
}

function setCurrentDropTarget(target) {
  if (currentDropTarget === target) {
    return;
  }

  clearCurrentDropTarget();
  currentDropTarget = target;
  currentDropTarget.classList.add("drop-target");
}

function clearCurrentDropTarget() {
  currentDropTarget?.classList.remove("drop-target");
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
  const container = document.getElementById("sessionContent");
  try {
    const response = await fetch(chrome.runtime.getURL("session-example.json"));
    if (!response.ok) {
      throw new Error(`Could not load session data (${response.status}).`);
    }
    renderSessionData(await response.json(), container);
  } catch (error) {
    console.error("Failed to load session data:", error);
    container?.replaceChildren(
      createMessage(`Failed to load session data: ${error.message}`, true)
    );
  }
}

loadExampleSession();
