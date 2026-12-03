## Lisia Nora repository style

The same in every Lisia Nora repository (github.com/Lisia-Nora).

- **README header**, centered in `<div align="center">`: the Lisia Nora fox logo `<img src=".github/assets/lisia-nora-logo.png" alt="Lisia Nora" width="160">` (never the words "Lisia Nora" in the title), then `# <Product name>`, one bold sentence saying what it is plus at most one plain sentence, badges (this repo's CI workflow, runtime), and a line of section links separated by ` · `. A screenshot may follow.
- **README body** in English, short sentences: Features, Quick start, Deployment, Development as they apply. Commands in fenced blocks, configuration in tables. Keep guides in the README, short, instead of a `docs/` folder; no throwaway notes.
- **Links**: other projects as `https://github.com/Lisia-Nora/<repo>`, container images as `ghcr.io/lisia-nora/<image>`. Exception: LisiaNora-USDX docs link only within that repo and describe the queue server generically.
- **Icons**: favicon, app and PWA icons use the same fox logo (source: https://lisianora.eu/_astro/1280-logo.DJeER08j.png); the wide logo with the name stays for in-app headers.
- **Branches**: work goes through pull requests into `develop`; `main` is what is deployed.
- **Language**: write everything in the repository and on GitHub in English: code, comments, docs, commit messages, branch names, issue and pull request titles and descriptions, review comments and release notes. Only in-app text for end users follows the product's audience language.
