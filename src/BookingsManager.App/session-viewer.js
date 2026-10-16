let sessionData = [];
let draggedTab = null;
let currentDropTarget = null;
const initializedDropContainers = new WeakSet();

function getSessionContainers() {
  return [
    document.getElementById("sessionContentLeft"),
    document.getElementById("sessionContentRight")
  ].filter(Boolean);
}

function renderSessionData(data) {
  if (!Array.isArray(data)) {
    throw new TypeError("Session data must be an array.");
  }

  sessionData = data;
  renderAllSessionViews();
}

function renderSessionView(data, container, openStates = []) {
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

function initializeDragAndDrop(container) {
  if (initializedDropContainers.has(container)) {
    return;
  }
  initializedDropContainers.add(container);

  container.addEventListener("click", (event) => {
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

  renderAllSessionViews();
}

function removeTab(target) {
  const tabs = sessionData[target.sessionIndex]?.tabs;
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
    const response = await fetch(chrome.runtime.getURL("session-example.json"));
    if (!response.ok) {
      throw new Error(`Could not load session data (${response.status}).`);
    }
    const data = await response.json();
    renderSessionData(data);
  } catch (error) {
    console.error("Failed to load session data:", error);
    containers.forEach((container) => {
      container.replaceChildren(
        createMessage(`Failed to load session data: ${error.message}`, true)
      );
    });
  }
}

loadExampleSession();
