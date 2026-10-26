var DRE = DRE || {};
DRE.SessionRepository = DRE.SessionRepository || {};


(function (context) {
  const SESSION_STORAGE_KEY = "SESSION-STORAGE-KEY";
  const ACTIVE_SESSION_STORAGE_KEY = "ACTIVE-SESSION-STORAGE-KEY";
  const SESSION_COPY_KEY_PREFIX = `${SESSION_STORAGE_KEY}:copy:`;
  let activeStorageKey = SESSION_STORAGE_KEY;

  async function save(sessionData) {
    validateSessionData(sessionData);
    await chrome.storage.local.set({
      [activeStorageKey]: sessionData,
      [ACTIVE_SESSION_STORAGE_KEY]: activeStorageKey
    });
  }

  async function saveAs(sessionData) {
    validateSessionData(sessionData);

    const timestamp = Date.now();
    let storageKey = `${SESSION_COPY_KEY_PREFIX}${timestamp}`;
    let suffix = 2;
    while ((await chrome.storage.local.get([storageKey]))[storageKey]) {
      storageKey = `${SESSION_COPY_KEY_PREFIX}${timestamp}-${suffix}`;
      suffix += 1;
    }

    await chrome.storage.local.set({
      [storageKey]: sessionData,
      [ACTIVE_SESSION_STORAGE_KEY]: storageKey
    });
    activeStorageKey = storageKey;
  }

  function validateSessionData(sessionData) {
    if (!sessionData || typeof sessionData !== "object"
        || !Array.isArray(sessionData.windows)) {
      throw new TypeError("Session data must be an object with a windows array.");
    }
  }

  async function load() {
    const storedKeys = await chrome.storage.local.get([
      SESSION_STORAGE_KEY,
      ACTIVE_SESSION_STORAGE_KEY
    ]);
    const preferredKey = storedKeys[ACTIVE_SESSION_STORAGE_KEY];
    if (typeof preferredKey === "string" && preferredKey.length > 0) {
      const activeData = (await chrome.storage.local.get([preferredKey]))[preferredKey];
      if (activeData) {
        activeStorageKey = preferredKey;
        return activeData;
      }
    }

    activeStorageKey = SESSION_STORAGE_KEY;
    return storedKeys[SESSION_STORAGE_KEY] || [];
  }
  
  // Public functions
  context.load = load;
  context.save = save;
  context.saveAs = saveAs;
})(DRE.SessionRepository);
