let tableShowAll = null;

$(document).ready(async function() {
 
  $("#btnSaveSession").on("click", async function(e) {
    e.preventDefault();
    await saveSessionHandler();
  });

  $("#btnRestoreSession").on("click", async function(e) {
    e.preventDefault();
    restoreSessionHandler();
  });

  $('#btnEditSession').on("click", async function(e) {
    e.preventDefault();
    await showEditSession();
  });

});


async function saveSessionHandler() {
  try {
    const sessionData = await DRE.SessionManager.getSessionData();
    await DRE.SessionRepository.save(sessionData);
    alert("Session saved successfully!");
  } catch (error) {
    alert(`Could not save session: ${error.message}`);
  }
}

async function restoreSessionHandler() {
  try {
    const sessionData = await DRE.SessionRepository.load();
    await DRE.SessionManager.setSessionData(sessionData);
    alert("Session restored successfully!");
  } catch (error) {
    alert(`Could not restore session: ${error.message}`);
  }
}

async function showEditSession() {
  await chrome.tabs.create({
    url: chrome.runtime.getURL("session-viewer.html"),
    active: true
  });
}



