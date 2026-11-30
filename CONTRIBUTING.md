# Contributing

These instructions are for working on `@labnol/js-config` itself. To use the package in another project, follow the [README](README.md).

## Development Checks

```bash
npm ci
npm test
npm run lint
npm run format:check
npm run test:consumer -- npm
```

The consumer check packs the package, installs it outside the repository, and verifies all five public exports and CLI access. It checks a minimal install without optional plugins and a full install with React and Tailwind. It needs network access to install dependencies and removes its temporary projects afterward.

Use `npm run test:consumer -- pnpm` or `npm run test:consumer -- yarn` to test pnpm or Yarn Classic. Install the corresponding package manager first. CI runs unit checks across Node 20.19, 22.13, 24, and 26, and consumer checks with npm, pnpm 10, and Yarn Classic on Node 24.

## Publish a Release

1. Commit your change, then run:

   ```bash
   npm version patch
   ```

   Use `patch` for a fix, `minor` for a new rule, or `major` for a change that flags existing code. The command runs the tests and the linter, bumps the version and pushes the commit and tag to GitHub. The tag starts a [GitHub Action](https://github.com/labnol/js-config/actions) that publishes the new version to npm within a few minutes.

2. In each project, install the new version:

   ```bash
   npm install -D @labnol/js-config@latest
   ```
