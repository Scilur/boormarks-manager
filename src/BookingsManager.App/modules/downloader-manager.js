var DRE = DRE || {};
DRE.SessionManager = DRE.SessionManager || {};


(function (context) {
    const api = 'http://localhost:6975';

    async function sendToDownloader(url) {
        window.open('hitomi://' + url);
    }

    async function getTypes() {
        await chrome.tabs.query(
            { active: true, currentWindow: true }, 
            async (tabs) => {
                const response = await fetch(api + '/types', {
                    method: 'POST',
                    body: JSON.stringify({ input: tabs[0].url }),
                });
                if (response.status === 200) {
                    const data = await response.json();
                    if (tabs[0].url) {
                        if (data['types'].length === 0) {
                            return false;
                        }
                        return true;
                    }
                }
            }
        );
    };

    async function download(url) {
        const response = await fetch (
            api + '/download', 
            {
                method: 'POST',
                body: JSON.stringify({ input: url }),
            }
        );
        const isSuccess = response.status === 200;
        return isSuccess;
    };

    async function updateDownloaderCookies() {

    chrome.cookies.getAll(
        { url: url }, 
        async (cookies) => {
            const parsed = [];
            cookies.forEach((cookie) => {
                parsed.push({
                    domain: cookie.domain,
                    expires: cookie.expirationDate,
                    name: cookie.name,
                    value: cookie.value,
                    path: cookie.path,
                });
            });

            const response = await fetch(api + '/update_cookies', {
                method: 'POST',
                body: JSON.stringify({ cookies: parsed }),
            });

            if (response.status === 200) {
                return true;
            } else {
                console.log(`err: ${response.status}`);
                console.log(`resp: ${JSON.stringify(await response.text())}`);
                return false;
            }
        });
    };

  
    // Public functions
    context.getTypes = getTypes;
    context.download = download;
    context.updateDownloaderCookies = updateDownloaderCookies;
})(DRE.SessionManager);








