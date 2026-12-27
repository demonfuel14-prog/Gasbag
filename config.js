// Gasbag settings. This is the only file you need to edit.
// While launchConfig is empty the site runs in practice mode with made-up coins.
window.GASBAG = {
  network: 'devnet',         // 'mainnet' or 'devnet' (devnet is Solana's free test network)
  workerUrl: 'https://gasbag-server.demonfuel14.workers.dev', // your Cloudflare Worker
  launchConfig: '',          // made on the owner page: yoursite/#/owner
  crewConfig: '',            // made on the owner page: the better rate for people who hold your coin
  officialMint: '',          // your own coin's contract address, once it exists
  officialName: 'Gasbag',
  officialTicker: 'GASBAG',
  crewMinimum: 1000000,      // how many of your coin someone must hold to get the crew rate
  hidden: [],                // coins to take off the site: ['address one', 'address two']
  reportUrl: '',             // where people report bad coins: an email address or an https link
  xUrl: '',                  // your X page, for example https://x.com/yourname
};
