var DRE = DRE || {};
DRE.SessionManager = DRE.SessionManager || {};


(function (context) {
  
  // session format:
  // {
  //     session: "session_name",
  //     datetime_stamp: "2023-10-01T12:00:00Z",
  //     windows: [{
  //             windowId: 1,
  //             name: "Window 1",
  //             tabs: [{
  //                     url: "https://example.com",
  //                     title: "Example"
  //                 }, {
  //                     url: "https://example2.com",
  //                     title: "Example 2"
  //                 }
  //             ]
  //         }
  //     ]
  // }

  async function getSessionData() {

    const hasTabsPermission = await chrome.permissions.contains({ permissions: ["tabs"] });
    if (!hasTabsPermission) {
      throw new Error('Chrome has not granted the "tabs" permission. Reload the extension at chrome://extensions and make sure it is loaded from src/MyFiller.App.');
    }

    const windows = await chrome.windows.getAll();
    const windowsData = await Promise.all(windows.map(async (window) => {
      const tabs = await chrome.tabs.query({ windowId: window.id });
      return {
        windowId: window.id,
        name: 'Window ' + window.id,
        tabs: tabs.map((tab) => ({
          url: tab.url,
          title: tab.title
        }))
      };
    }));

    const now = new Date();
    const sessionData = {
      session_name: "session-" + now.getTime(),
      datetime_stamp: now.toISOString(),
      windows: windowsData
    };
    return sessionData;
  }

  async function setSessionData(sessionData) {
    if (!Array.isArray(sessionData?.windows)) {
      throw new Error("Session data must be an array.");
    }

    const sessionUrls = sessionData.windows.map((session) => {
      if (!Array.isArray(session.tabs)) {
        throw new Error("Each session must contain a tabs array.");
      }

      return session.tabs.map((tab) => {
        if (typeof tab.url !== "string" || tab.url.length === 0) {
          throw new Error("Each saved tab must contain a URL.");
        }

        return tab.url;
      });
    });

    for (const urls of sessionUrls) {
      await chrome.windows.create(urls.length > 0 ? { url: urls } : {});
    }
  }
  
  // Public functions
  context.getSessionData = getSessionData;
  context.setSessionData = setSessionData;
})(DRE.SessionManager);
