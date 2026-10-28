var DRE = DRE || {};
DRE.SessionManager = DRE.SessionManager || {};

(function (context) {
  const api = "http://localhost:6975";

  async function getTypes(url) {
    if (typeof url !== "string" || url.length === 0) {
      throw new TypeError("A URL is required to check downloader support.");
    }

    const response = await postJson("/types", { input: url });
    const data = await response.json();
    if (!Array.isArray(data.types)) {
      throw new Error("Downloader returned an invalid types response.");
    }

    return data.types;
  }

  async function download(url) {
    if (typeof url !== "string" || url.length === 0) {
      throw new TypeError("A URL is required to create a download task.");
    }

    await postJson("/download", { input: url });
    return true;
  }

  async function getList() {
    let response;
    try {
      response = await fetch(`${api}/list`);
    } catch (error) {
      throw new Error(`Could not connect to Hitomi Downloader at ${api}: ${error.message}`);
    }

    if (!response.ok) {
      const details = await response.text();
      const suffix = details ? `: ${details}` : "";
      throw new Error(`Hitomi Downloader returned HTTP ${response.status}${suffix}`);
    }

    const html = await response.text();
    const document = new DOMParser().parseFromString(html, "text/html");
    return Array.from(document.querySelectorAll("a[href][rel]"))
      .filter((anchor) => anchor.relList.contains("noopener")
        && anchor.relList.contains("noreferrer"))
      .map((anchor) => new URL(anchor.getAttribute("href"), `${api}/list`).href);
  }

  async function postJson(path, payload) {
    let response;
    try {
      response = await fetch(`${api}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
    } catch (error) {
      throw new Error(`Could not connect to Hitomi Downloader at ${api}: ${error.message}`);
    }

    if (!response.ok) {
      const details = await response.text();
      const suffix = details ? `: ${details}` : "";
      throw new Error(`Hitomi Downloader returned HTTP ${response.status}${suffix}`);
    }

    return response;
  }

  context.getTypes = getTypes;
  context.download = download;
  context.sendToDownloader = download;
  context.getList = getList;
})(DRE.SessionManager);
