# Contributing

Thanks for helping! Bug reports, ideas and pull requests are all welcome.

## Branches

- **Open pull requests against `development`.** New work is collected there and tested in betas.
- `main` only holds the released versions: it moves forward with each release, so a pull request against it would skip the betas.

## A pull request

1. Fork the repository and branch off `development`.
2. Set it up and check it as the [README](README.md#development) shows: `pnpm install`, then `pnpm test` and `pnpm typecheck` must pass.
3. Give a new or changed behaviour a test (see [addons/glowing-bars/test/README.md](addons/glowing-bars/test/README.md)).
4. Write the commit messages and the pull request's title as [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `feat(glowing-bars): the summary`, in lower case, with no full stop.
5. Fill in the pull request template: what changes and why, and how to try it in game.

Your first pull request here waits for a maintainer to start its checks (GitHub does this for every new contributor), so
don't worry if CI shows nothing at first.

## An issue

Use the issue forms: they ask for the addon, the class and spell, and what you saw. The quickest way to talk about an idea
is the Discord server linked in the addon's Help tab.
