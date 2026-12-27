# Setting up Gasbag

Everything here is free except the real launch in part 5. Do the parts in order.

## 1. Put the code on GitHub

1. Unzip `gasbag.zip` and open the `gasbag` folder inside.
2. On GitHub make a new repository called `gasbag`.
3. Choose "uploading an existing file". Select everything inside the folder and drag it in. `index.html` must sit at the top level, not inside another folder. Commit.

## 2. Put the site online (Cloudflare Pages)

GitHub Pages is fine for the practice demo, but its rules do not allow sites that are mainly for transactions, so the real site goes on Cloudflare.

1. In Cloudflare open **Workers & Pages**, then **Create application**. At the bottom choose **Get started** or **Continue to Pages**.
2. **Import an existing Git repository**, pick GitHub, pick `gasbag`, then **Begin setup**.
3. No framework. Leave the build command empty. For the output directory use `/`. **Save and Deploy**.
4. Write down your site address, for example `https://gasbag.pages.dev`. It may differ if the name was taken. If so, change `https://gasbag.pages.dev/og.jpg` in `index.html` to match.

From now on, every change you commit on GitHub goes live by itself.

## 3. Turn on the server (Cloudflare Worker)

1. Get a free Solana connection from a provider such as Helius. Copy the **devnet** RPC URL for now. Treat it like a password: never put it in GitHub.
2. In Cloudflare open **Workers KV**, **Create instance**, name it `gasbag-store`, **Create**.
3. **Workers & Pages**, **Create application**, **Start with Hello World!**. Name it `gasbag-server` and **Deploy**.
4. **Edit code**, delete the sample, paste in all of `worker/worker.js`, and deploy.
5. **Bindings** tab, **Add binding**, **KV namespace**. Variable name `STORE`, namespace `gasbag-store`.
6. **Settings**, **Variables and Secrets**, **Add**:
   - type Secret, name `RPC_URL`, value your devnet RPC URL
   - a plain text one, name `SITE`, value your site address from part 2, with no slash at the end
7. Open the Worker's address with `/health` on the end. It should say `"ok":true,"pictures":true,"chain":true`.

## 4. Rehearse on the test network

1. On GitHub edit `config.js`: `network: 'devnet'`, and `workerUrl` set to the Worker's address. Commit and wait a minute.
2. Switch your wallet to devnet. Get free test SOL from https://faucet.solana.com.
3. Open your site with `/#/owner` on the end. Connect and make both settings.
4. Paste the two lines it shows into `config.js` and commit.
5. Launch a coin, buy, sell, collect the creator fees in Pocket, and collect your own on the owner page. Do it on a computer and in a phone wallet's browser.

Do not go further until all of that works.

## 5. Go live

1. Change the `RPC_URL` secret to your **mainnet** RPC URL.
2. In `config.js` set `network: 'mainnet'`, and empty `launchConfig` and `crewConfig`.
3. Open the owner page with the wallet that should earn the fees. **It earns your share for good and cannot be swapped later.** Make both settings and paste the two lines into `config.js`.
4. Set `reportUrl` (an email address or an https link) and `xUrl`.
5. Launch your own coin on the site and put its address in `officialMint`. Holders of `crewMinimum` coins now get the crew rate.

## Taking a bad coin down

Add its address to `hidden` in `config.js`, for example `hidden: ['ADDRESS1', 'ADDRESS2']`, and commit. It leaves the sky and the board, its picture and links disappear, and buying stops on your site. People who hold it can still sell. Nobody can delete a coin from Solana itself, so it can still trade elsewhere. To delete the picture too, remove its `i:` entry in the `gasbag-store` KV.

## What you earn

Every trade pays 1%. On a standard launch, 0.4% goes to the coin's creator, 0.4% to you and 0.2% to Meteora. On a crew launch, 0.6% goes to the creator and 0.2% to you. After a coin reaches the top you and the creator each own locked liquidity that keeps earning; that part is collected on Meteora's site, not on the owner page.

## Good to know

- The crew rate is checked by the website. Someone skilled could launch with the crew settings directly. You would still earn the 0.2%.
- The Solana library loads from esm.sh at a fixed version.
- Running a launchpad can have legal duties where you live. Ask a lawyer before you promote it.
