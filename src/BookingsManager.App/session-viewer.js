function renderSessionData(data, container = document.getElementById("sessionContent")) {
  if (!Array.isArray(data)) {
    throw new TypeError("Session data must be an array.");
  }
  if (!container) {
    throw new Error("Session content container was not found.");
  }

  container.replaceChildren();

  if (data.length === 0) {
    container.append(createMessage("No session windows found."));
    return;
  }

  data.forEach((session, index) => {
    const card = document.createElement("details");
    card.className = "session-card";
    card.open = true;

    const heading = document.createElement("summary");
    const windowLabel = session?.windowId == null
      ? `Window ${index + 1}`
      : `Window ${session.windowId}`;
    const tabs = Array.isArray(session?.tabs) ? session.tabs : [];
    heading.textContent = `${windowLabel} (${tabs.length} tabs)`;
    card.append(heading);

    const cardContent = document.createElement("div");
    cardContent.className = "session-card-content";
    if (tabs.length === 0) {
      cardContent.append(createMessage("No tabs in this window."));
    } else {
      tabs.forEach((tab) => cardContent.append(createTabItem(tab)));
    }

    card.append(cardContent);
    container.append(card);
  });
}

function createTabItem(tab) {
  const item = document.createElement("div");
  item.className = "session-tab-item";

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
