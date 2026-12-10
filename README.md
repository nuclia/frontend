![CI](https://github.com/nuclia/frontend/actions/workflows/deploy.yml/badge.svg)
[![FOSSA Status](https://app.fossa.com/api/projects/git%2Bgithub.com%2Fnuclia%2Ffrontend.svg?type=shield)](https://app.fossa.com/projects/git%2Bgithub.com%2Fnuclia%2Ffrontend?ref=badge_shield)

# Nuclia frontend apps and libraries

## Table of contents

- [Before Installation](#before-installation)
- [Installation](#installation)
- [Dependencies Updates](#dependencies-updates)
- [Angular template diagnostics](#angular-template-diagnostics)
- [Dashboard](#dashboard)
- [Widget](#widget)
- [Auth app and onboarding flow](#auth-app-and-onboarding-flow)
- [Admin app](#admin-app)
- [SDK](#sdk)
- [Design system](#design-system)
- [CI/CD Deployment](#cicd-deployment)
- [Maintenance page](#maintenance-page)
- [Linters](#linters)
- [AI](#ai)

---

## Prerequisites

First you need to have NVM, NODE and YARN installed.

To install [nvm](https://github.com/nvm-sh/nvm#installing-and-updating), run:

```
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.3/install.sh | bash
```

or

```
wget -qO- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.3/install.sh | bash
```

To check if it was installed properly, close and reopen the terminal and run `command -v nvm` and should return `nvm`. In case there is something else going on, troubleshoot with [this documentation](https://github.com/nvm-sh/nvm#troubleshooting-on-macos). To see all the commands, simply run `nvm`.

To install the latest stable version of [node](https://nodejs.org/en), run:

```
nvm install --lts
```

To check if node and npm is properly installed, run: `node --version` and `npm --version`.
<sub>Any problems should be resolved with the [nvm documentation](https://github.com/nvm-sh/nvm#readme).</sub>

To install [yarn](https://classic.yarnpkg.com/lang/en/docs/install/#mac-stable), run:

```
npm install --global yarn
```

Check if Yarn is installed by running: `yarn --version`.

#### Note

In the rest of this documentation, we use commands like `nx` and `missdev`. Those can be find in `node_modules/.bin` folder.
You can also install `nx` globally:

```
npm install -g nx
```

## Dependencies installation

```
yarn
```

Pastanaga-angular installation must be done through [missdev](https://github.com/collective/mrs-developer) so `sistema-demo` (our old DS) can run.
Our new Spartan design system is also installed in pdp-ui lib through missdev:

```
yarn missdev
```

If it fails for any reason, you can try to clone Pastanaga manually:

```
cd libs
git clone git@github.com:plone/pastanaga-angular.git
```

## Dependencies Updates

It's important to keep all our dependencies up-to-date, and we use nx migration tool in order to update our nx and angular dependencies.
Now we have an npm harness in place in order to protect our repo from supply chain attacks, with a minimal age gate of two weeks for new packages.

When running the migration command, you may encounter the following error:

```sh
nx migrate 23.2 --verbose

 NX   An error occurred while checking the provenance of nx@latest. This might be due to a custom registry configuration (https://pkg.harness.io/pkg/ct8onj8YTdaXtKaFsYCRLg/org-nuclia-npm/npm/). Please check whether provenance is correctly configured for your registry. To disable this check at your own risk, you can set the NX_SKIP_PROVENANCE_CHECK environment variable to true.

 Error: No attestation URL found
Error: An error occurred while checking the provenance of nx@latest. This might be due to a custom registry configuration (https://pkg.harness.io/pkg/ct8onj8YTdaXtKaFsYCRLg/org-nuclia-npm/npm/). Please check whether provenance is correctly configured for your registry. To disable this check at your own risk, you can set the NX_SKIP_PROVENANCE_CHECK environment variable to true.
 Error: No attestation URL found
    at ensurePackageHasProvenance (/Users/pellerin/Workspace/nuclia/frontend/node_modules/nx/dist/src/utils/provenance.js:40:19)
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
    at async nxCliPath (/Users/pellerin/Workspace/nuclia/frontend/node_modules/nx/dist/src/command-line/migrate/migrate.js:2415:5)
    at async /Users/pellerin/Workspace/nuclia/frontend/node_modules/nx/dist/src/command-line/migrate/migrate.js:2333:23
    at async handleErrors (/Users/pellerin/Workspace/nuclia/frontend/node_modules/nx/dist/src/utils/handle-errors.js:9:24)
    at async Object.handler (/Users/pellerin/Workspace/nuclia/frontend/node_modules/nx/dist/src/command-line/migrate/command-object.js:15:39)
```

In which case, simply add the env variable at the beginning of the command:

```sh
NX_SKIP_PROVENANCE_CHECK=true nx migrate 23.2 --verbose
```

You may still have an error message in case some packages are not old enough:

```sh
NX_SKIP_PROVENANCE_CHECK=true nx migrate 23.2 --verbose

 NX   All versions satisfying "23.2" are quarantined

Wait until a matching version is older than the configured window, lower yarn npmMinimalAgeGate (20160 min), or add nx to npmPreapprovedPackages in .yarnrc.yml.
```

in which case you just have to check the release date of the targetted packages and try again once they're more than 2 weeks old.

## Angular template diagnostics

All Angular apps use the default warning level for `nullishCoalescingNotNullable` (NG8102) and
`optionalChainNotNullable` (NG8107). Keep optional chaining and nullish fallbacks only where values can
actually be null or undefined, accounting for template control-flow narrowing.

To check an app and its shared-library templates without bundling, run:

```sh
yarn ngc -p apps/dashboard/tsconfig.app.json --noEmit
```

The separately checked-out, Git-ignored Pastanaga source currently reports NG8107 for
`mobileCell?.label` inside the `mobileCell?.sortable` guard in
`libs/pastanaga-angular/projects/pastanaga-angular/src/lib/table/table-sortable-header/table-sortable-header.component.html`.
That dependency warning needs an upstream Pastanaga fix; it is not suppressed by the apps.

## Dashboard

Start by creating an account with an email and password (as SSO doesn't work locally).

- for Nuclia employees:

  In `apps/dashboard/src/environments_config`, create a file `local-stage/app-config.json` with the correct configuration to use the stage server. <sub>Ask a supervisor to get a proper configuration.</sub>

  Then you can run the dashboard locally and use the credential created previously to log in:

  ```
  nx serve dashboard
  ```

- for external developers:

  You can use the production server with your real account by running:

  ```
  nx serve dashboard -c local-prod
  ```

  Note: the login page will automatically redirect you to the https://nuclia.cloud so you can login and will redirect back to http://localhost:4200 with the auth token.

## Widget

[Documentation](https://docs.nuclia.dev/docs/rag/advanced/widget/features)

In the demo, the knowledge box id is hardcoded in `apps/search-widget-demo/src/App.svelte`.
Before launching the demo, replace this id by the one for your own **public** knowledge box.

Run the demo:

```
nx serve search-widget-demo
```

Build the widget:

```
nx build search-widget
```

When you have some local changes to the widget you'd like to test on the dashboard, you need to:

- build the widget
- copy the resulting `nuclia-widget.umd.js` to `assets` folder of dashboard app
- in `app.init.service.ts`, replace the line

```ts
injectWidget(`${config.backend.cdn}/nuclia-widget.umd.js`);
```

by `injectWidget('/assets/nuclia-widget.umd.js');`

## Auth app and onboarding flow

The auth app supports the OAuth workflow and other auth related features.

As the backend is redirecting to the server, it might be painful to work locally on features using auth app, like onboarding flow for example.

When we need to test features like onboarding flow, they are two solutions:

- either deploy your branch to the dev cluster to test it in integration (but deployments take time, so that's not always the best)
- or run both auth and dashboard apps locally with a proxy allowing to let the browser think that real auth/dashboard URL are actually pointing to your local computer.

### Setup certificates and nginx server for the apps

Install brew first if you don't already have it https://brew.sh/.
Then you need to install a few dependencies:

```sh
brew install nginx mkcert nss
```

Create the certificates needed for both auth and dashboard apps. The following commands are for working with dev cluster as a backend, if you want to work with stage, replace `auth.gcp-global-dev-1.nuclia.io` by `auth.stashify.cloud` in all the commands and in the nginx template.

**Note**:

- We created new local-stage-proxy and local-dev-proxy configurations for dashboard app, ask a supervisor to give it to you.
- Make sure you have a `siteKey` property in your `app-config.json` on local-dev and local-stage of all your apps in order to have the OAuth working well with local proxy. If you don't have `siteKey`, ask a supervisor to provide them to you.

Commands to create the certificates:

```bash
cd ./local_server
mkcert -install
mkcert auth.gcp-global-dev-1.nuclia.io
mkcert rag.gcp-global-dev-1.nuclia.io
mkcert platform.gcp-global-dev-1.nuclia.io
```

Then copy `local_server/nginx.template.conf` to a `nginx.conf` and use your local certificates in it.

Finally, using sudo, in `/etc/hosts`, add commented proxies for stage and dev clusters:

```bash
# ----- Local Auth Proxy -----
#127.0.0.1   localhost auth.stashify.cloud
#127.0.0.1   localhost rag.stashify.cloud
#127.0.0.1   localhost platform.stashify.cloud
#127.0.0.1   localhost auth.gcp-global-dev-1.nuclia.io
#127.0.0.1   localhost rag.gcp-global-dev-1.nuclia.io
#127.0.0.1   localhost platform.gcp-global-dev-1.nuclia.io
```

The admin app is served under `https://platform.<env>/admin/`.

You will uncomment the lines corresponding to the cluster (dev or stage) you want to use whenever you need it.

Those steps need to be done only once.

### Setup a proxy to work locally with auth and dashboard apps

Finally, you should run the apps specifying the host.
When working with dev cluster as a backend:

- dashboard: `nx run dashboard:serve:local-dev-proxy  --host 127.0.0.1`
- admin: `nx run admin:serve:local-dev  --host 127.0.0.1`
- auth: `nx run auth:serve:local-dev --host 127.0.0.1`

When working with stage as a backend:

- dashboard: `nx run dashboard:serve:local-stage-proxy  --host 127.0.0.1`
- admin: `nx run admin:serve:local-stage  --host 127.0.0.1`
- auth: `nx run auth:serve:local-stage --host 127.0.0.1`

Finally, enable your proxy and launch the nginx local server from `local_server` folder:

```bash
cd local_server
sudo nano /etc/hosts  # uncomment the 3 lines corresponding to the environment you're using then save
sudo nginx -p $(pwd) -c nginx.conf -g 'daemon off;'
```

**Notes**:
Do not forget to comment the lines added in `/etc/hosts` once finished, else you will not be able to access the real cluster.
In case of trouble accessing the dashboard after the proxy has been removed from `/etc/hosts`, reboot your browser (working on private window is a good way to avoid troubles).

## Admin app

In `apps/admin/src/environments_config`, create a file `local-stage/app-config.json` with the correct configuration to use the stage server. <sub>Ask a supervisor to get a proper configuration.</sub>

Then you can run the admin app locally and use the credential created previously to log in:

```
nx serve admin
```

The admin app runs locally on port 4300 and is served under `/admin/` (`http://localhost:4300/admin/`), so you can run both the **admin app** and the **dashboard app** at the same time.

To make the locally-running dashboard app route account-management pages to your local admin app, add `"adminOrigin": "http://localhost:4300/admin"` inside the `"backend"` object of `apps/dashboard/src/environments_config/local-stage/app-config.json`.

## SDK

[Documentation](https://docs.nuclia.dev/docs/develop/js-sdk/)

## Design system

### Sistema: old design system (deprecated)

Sistema is Nuclia's first design system. It is based on [Pastanaga](https://github.com/plone/pastanaga-angular) — which is installed via mrs-developer — and lives in `./libs/sistema`.

The demo is available at [https://nuclia.github.io/frontend](https://nuclia.github.io/frontend).

To update the glyphs sprite:

- add/remove/edit glyphs in `libs/sistema/glyphs` folder
- run `update_icons` script:

```shell
./libs/sistema/scripts/update_icons.sh
```

Sistema and Pastanaga are now entering simple maintenance mode as we will switch to a new DS for the new PDP studio monorepo: if we find some bugs, we will fix them, but we won't add new components or new features to existing components.

### UI lib: our new design system

Our new design system is based on [Spartan](https://www.spartan.ng/documentation/introduction), an angular UI library based on ShadCN.

It is imported from `data-platform` UI lib into local `./libs/pdp-ui` through missdev.

The storybook is deployed on https://storybook.stashify.cloud.

Running the storybook locally is possible only from data-platform monorepo.

It is possible to work on UI components that are integrated on any app from this monorepo. To do so, update the branch in `mrs-developer.json`. For example:

```json
  "pdp-ui": {
    "url": "git@github.com:nuclia/data-platform.git",
    "https": "https://github.com/nuclia/data-platform.git",
    "path": "/frontend-angular/libs/ui",
    "package": "@progress/pdp-ui",
    "branch": "your-branch-name"
  }
```

Then run missdev to load this branch:

```sh
yarn missdev
```

Do the modifications you need in `pdp-ui` lib and test them in the application. Then you can commit your changes directly in pdp-ui folder:

```sh
cd libs/pdp-ui
git add .
git commit -m "Your commit message"
git push origin your-branch-name
```

From there, you can double check your changes by pulling your branch in data-platform and running unit tests and storybook before creating a PR.

Don't forget to put back `"branch": "main"` in mrs-developer before creating a PR on `nuclia/frontend` (if needed).

## CI/CD Deployment

### Scope

CI/CD deployment does not cover:

- the SDK as it is released in the NPM registry;
- the NucliaDB admin app as it is released in the Python registry.

It covers:

- the dashboard (not active at the time I am writing this doc, but will be soon);
- the widget (not active at the time I am writing this doc, but will be soon);
- the manager app

### Deploying to stage

When merging a PR, if it impacts the manager app, it is built and our `deploy_manager` job (in our `deploy` GitHub Action) will update Helm and then trigger a Repository Dispatch event to the `frontend_deploy` repo.

That's how the manager is deployed to **stage**.

### Promoting to production

Once the app is deployed on stage, you can promote it to production by going to https://github.com/nuclia/core-apps/actions/workflows/promote-to-global-production.yaml and clicking on "Run workflow".
Then, choose `auth`, `app`, `docs`, or `manager` component in the list (keep the default values for the rest) and click on "Run workflow".

To deploy the widget, use [https://github.com/nuclia/core-apps/actions/workflows/cdn-sync.yaml](https://github.com/nuclia/core-apps/actions/workflows/cdn-sync.yaml).

### About ArgoCD

ArgoCD allows to monitor deployments and also to read the logs of the different pods.

[Full documentation](https://github.com/nuclia/internal/blob/master/platform/cd-strategy.md)

## Maintenance page

The maintenance page is in `./maintenance`.
It is deployed manually to stage using the following command:

```sh
gsutil cp -r ./maintenance gs://ncl-cdn-gcp-global-stage-1
```

## External dependencies

We used to load some external libs from cdn.jsdelivr.net or cd./dashjs.net, but it was sometimes conflicting with some customers security policy.

So the following files have been manually uploaded in the Nuclia CDN:

https://cdn.jsdelivr.net/npm/marked/marked.min.js
https://cdn.jsdelivr.net/npm/pdfjs-dist@2.16.105/build/pdf.min.js
https://cdn.jsdelivr.net/npm/pdfjs-dist@2.16.105/build/pdf.worker.js\n
https://cdn.jsdelivr.net/npm/pdfjs-dist@2.16.105/web/pdf_viewer.css
https://cdn.dashjs.org/v4.7.1/dash.all.min.js

## Linters

We use **Prettier**, **ESLint**, and **SonarQube** to keep the codebase consistent and catch issues early.

### Pre-commit hook

A **Husky** pre-commit hook (`.husky/pre-commit`) runs automatically on every commit, in order:

1. `lint-staged` formats staged files with Prettier.
2. `nx affected --target=lint --uncommitted` runs ESLint on the projects affected by your uncommitted changes.
3. `nx affected --target=test --uncommitted` runs unit tests for those same affected projects.

The commit is blocked if any step fails, so problems are caught locally instead of in CI/review.

### SonarQube

SonarQube runs automatically in CI (see `.github/workflows/sonarqube.yml`) on every PR to `main`, so you don't need local access just to get a scan on your changes. Project configuration, including justified rule exclusions, lives in `sonar-project.properties` at the repo root.

Local access to the SonarQube dashboard (e.g. to browse existing issues) requires the **company VPN**. To get set up:

1. Ask IT support to create you a SonarQube user account.
2. Ask your supervisor to add that user to the `nuclia-frontend` project.
3. Log in and generate a personal access token.
4. Use the token to connect to [https://sonar.progress.com](https://sonar.progress.com).

## AI

This repo ships AI tooling on top of GitHub Copilot: a set of **skills** and **agents** encoding
the conventions we use in this project. They live under `.github/` (`.github/skills/` and
`.github/agents/`), so any Copilot client picking up this repo can use them automatically.

If you're using an AI coding assistant here, these help it write code that's closer to our
conventions and spend less time re-discovering the codebase on its own. As part of this, every
app and every big lib has its own `AGENTS.md` describing its structure, conventions, and gotchas —
check the relevant one before working in a sub-project.

### Keeping AGENTS.md up to date

`AGENTS.md` files can drift from the code over time. The **`knowledge-keeper`** agent
(`.github/agents/knowledge-keeper.md`) syncs them against the latest state of the code. Run it
after landing a big feature, or every once in a while as general maintenance.

It also keeps the **`product-knowledge`** skill (`.github/skills/product-knowledge/`) — our
cached copy of the platform API docs used by AI clients — in sync. For that part, it needs the
[`nuclia/docs`](https://github.com/nuclia/docs) repo checked out locally as a sibling folder of
this repo (i.e. `../docs` relative to this project).

Knowledge sync is manual for now: trigger it by typing `sync knowledge` in your Copilot client.

## License

[![FOSSA Status](https://app.fossa.com/api/projects/git%2Bgithub.com%2Fnuclia%2Ffrontend.svg?type=large)](https://app.fossa.com/projects/git%2Bgithub.com%2Fnuclia%2Ffrontend?ref=badge_large)
