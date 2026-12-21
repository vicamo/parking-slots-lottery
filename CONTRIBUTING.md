# Contributing

## Local development and builds

Use Node.js 22 for tests and builds, and Python 3 for the development server.

```sh
npm ci
npm run dev
# Open http://localhost:5173
npm test
npm run build
```

The build output is in `dist/`. To deploy with GitHub Pages, select **GitHub Actions** under **Settings → Pages → Source**. Changes to `main` deploy automatically after the checks pass. All asset paths are relative, so the site supports repository Pages subpaths.

## Code quality checks

Run `npm ci` to install the development tools at their locked versions, then install pre-commit and enable the Git hook:

```sh
python3 -m pip install pre-commit
pre-commit install
pre-commit run --all-files
```

Before each commit, the hook uses the project's Prettier installation to format supported text files and ESLint to check JavaScript. If formatting changes a file, review and stage those changes before committing again. New files must be added to Git before `--all-files` includes them.

You can also run the checks directly:

```sh
npm run lint
npm run format:check
npm run format
```

CI uses the same tools to check the entire project before running tests and building the site. The formatting conventions are two-space indentation, single quotes in JavaScript, and trailing commas. The license text and generated lockfile are excluded from formatting.

## Automated releases

Release Please creates and updates release pull requests from Conventional Commits when `main` changes or the workflow is run manually. Merging a release PR creates a version tag and GitHub Release. The Node release strategy updates `package.json`, `package-lock.json`, `CHANGELOG.md`, and the version manifest. It does not publish to npm; Pages continues to use its existing deployment workflow.

The configured version baseline is `0.1.0`. Use `feat: ...` for features and `fix: ...` for fixes. Mark breaking changes with `feat!: ...` or a `BREAKING CHANGE:` footer. Commits such as `chore:` and formatting-only changes generally do not trigger a release PR on their own. When squash-merging, preserve a Conventional Commit message in the PR title or final commit message.

Under **GitHub Settings → Actions → General**, allow GitHub Actions to create and approve pull requests. The workflow defaults to `GITHUB_TOKEN`; release PRs created with this token do not automatically trigger other Actions workflows. To run CI automatically on release PRs, configure the `RELEASE_PLEASE_TOKEN` secret with a token that has read and write access to this repository's Contents, Issues, and Pull requests. Without that secret, a maintainer can manually run **Check and deploy Pages** from the Actions tab, selecting the release PR branch. The release workflow also supports `workflow_dispatch`. See the [Release Please documentation](https://github.com/googleapis/release-please-action#other-actions-on-release-please-prs) for token behavior and configuration.
