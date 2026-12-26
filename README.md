# filipkunc.com

My [personal website](https://filipkunc.com) with articles and demos of my work.

It is a static [Astro](https://astro.build) + MDX site served by a tiny Node static server, packaged as a container and deployed to a small [Hetzner](https://www.hetzner.com) box behind [Caddy](https://caddyserver.com).

## Run it locally

```sh
npm install
npm run dev      # http://localhost:4321
```

Other scripts:

- `npm run build` — build the static site and the Node server
- `npm run preview` — serve the built site
- `npm run check` — type-check the site and the server
- `npm run verify` — run the posts' code snippets and capture their output
- `./deploy.sh --build-only` — build the deploy image without shipping it

## Writing credits

Set `authorship` in each post's frontmatter to `filip`, `with-codex` or `with-claude`.
This describes how the article was written, independently of the tools used for code, artwork or videos.
Hover over, focus or tap the icon beside the date to see the credit and a link to the [About page](https://filipkunc.com/about#writing).

## Deploying

Every push to `main` starts the production workflow in
`.github/workflows/deploy.yml`. It builds the image with `./deploy.sh --build-only`
while `.github/workflows/checks.yml` runs the same checks as on pull requests.
Types and unit tests run alongside three Playwright shards. Each shard has
its own runner and one SwiftShader worker. The required `checks` job passes
only when all the test jobs succeed.

After both the checks and build pass, the deploy job loads the image from
this workflow run, verifies its commit tag, and runs `./deploy.sh` for the
SSH transfer, restart and health check. Only this job needs the two
repository secrets, `DEPLOY_SSH_KEY` (a dedicated key authorized for the deploy
user on the box) and `DEPLOY_KNOWN_HOSTS` (`ssh-keyscan filipkunc.com`) — run
`./scripts/setup-actions-deploy.sh` once from a machine with SSH access to the
box to generate, authorize, and upload both. A
manual `Rollback` workflow retags a previously-shipped image via
`./rollback.sh`. Running `./deploy.sh` locally still works unchanged.

## Layout

- `src/content/posts/` — the posts, one folder per post (`index.mdx` plus its assets)
- `src/components/` — the interactive demos (Monaco editors, the type/JSON validator, diagrams)
- `src/server/` — the static file server that ships in the image
- `games/nelinka/` — Nelinka’s tests and classic game. The Czech and English campaign is pinned in `public/nelinka/`
- `ansible/` — one-time provisioning for the box
- `deploy.sh`, `rollback.sh` — build the image locally and ship it over SSH. `./deploy.sh --build-only` stops after the local build, reproducing the container's `.dockerignore` context so it catches issues that `npm run build` (which builds the working tree directly) cannot

Some posts run their own code at build time, so the snippets you read are exactly what ran. The headers on those snippets link back to the lines here on GitHub. See `npm run verify` and `src/lib/snippets.ts` for how that works.

## Code scanning

GitHub CodeQL uses advanced setup in `.github/workflows/codeql.yml`. Keep
default setup off while this workflow is active. Every push to main, Tuesday
at 04:23 UTC and manual runs scan all five language groups. On pull requests
the Rust job checks the merge diff before starting analysis. Keep its file
patterns in sync with any new inputs embedded by Rust or read by build scripts.
Only main saves the Cargo cache. Bump the cache key version to invalidate it.
