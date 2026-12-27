# Setting up Gasbag

Everything here is free except part 4. Do the parts in order.

## 1. Put the code on GitHub

1. Unzip `gasbag.zip` and open the `gasbag` folder inside.
2. On GitHub make a new repository called `gasbag`.
3. Choose "uploading an existing file". Select everything inside the folder and drag it in. `index.html` must sit at the top level, not inside another folder. Commit.

## 2. Already done

- Site: https://gasbag.demonfuel14.workers.dev (Cloudflare Worker `gasbag`; every commit on GitHub goes live by itself)
- Server: https://gasbag-server.demonfuel14.workers.dev (Worker `gasbag-server`, storage `gasbag-store`)

If the site ever moves to another address, change `SITE` on the server and the `og.jpg` address in `index.html`.

## 3. Rehearse on the test network (free)

1. Switch your wallet to devnet. Get free test SOL from https://faucet.solana.com.
2. Open https://gasbag.demonfuel14.workers.dev/#/owner, connect, and make both settings.
3. Paste the two lines it shows into `config.js` on GitHub and commit. Wait a minute.
4. Launch a coin, buy, sell, collect the creator fees in Pocket, and collect your own on the owner page. Do it on a computer and in a phone wallet's browser.

Do not go further until all of that works.

## 4. Go live (costs a little SOL)

1. Get a free **mainnet** RPC URL from a provider such as Helius. Treat it like a password: never put it in GitHub.
2. In Cloudflare open `gasbag-server`, Settings, Variables and secrets. Delete the `RPC_URL` that is there and add a new one, ticked **Secret**, with your mainnet URL.
3. In `config.js` set `network: 'mainnet'`, and empty `launchConfig` and `crewConfig`.
4. Open the owner page with the wallet that should earn the fees. **It earns your share for good and cannot be swapped later.** Make both settings and paste the two lines into `config.js`.
5. Set `reportUrl` (an email address or an https link) and `xUrl`.
6. Launch your own coin on the site and put its address in `officialMint`. Holders of `crewMinimum` coins now get the crew rate.

## Taking a bad coin down

Add its address to `hidden` in `config.js`, for example `hidden: ['ADDRESS1', 'ADDRESS2']`, and commit. It leaves the sky and the board, its picture and links disappear, and buying stops on your site. People who hold it can still sell. Nobody can delete a coin from Solana itself, so it can still trade elsewhere. To delete the picture too, remove its `i:` entry in the `gasbag-store` KV.

## What you earn

Every trade pays 1%. On a standard launch, 0.4% goes to the coin's creator, 0.4% to you and 0.2% to Meteora. On a crew launch, 0.6% goes to the creator and 0.2% to you. After a coin reaches the top you and the creator each own locked liquidity that keeps earning; that part is collected on Meteora's site, not on the owner page.

## Good to know

- The crew rate is checked by the website. Someone skilled could launch with the crew settings directly. You would still earn the 0.2%.
- The Solana library loads from esm.sh at a fixed version.
- Running a launchpad can have legal duties where you live. Ask a lawyer before you promote it.
