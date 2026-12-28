# Contributing

Changes are welcome as pull requests. A new game is a good first change.

## What you can do

- **Use it**: run, change, share and sell it under the [MIT licence](LICENSE). Keep the licence text with it.
- **Report a problem or ask for a feature**: open an issue. Remove names, addresses and keys from logs first.
- **Send a change**: fork the repository and open a pull request. For a larger change open an issue first.
- **Report a security problem**: privately, as [SECURITY.md](SECURITY.md) describes, never in an issue.

Only the maintainers merge. The checks of a first pull request start after a maintainer allows them; a pull
request is merged when they are green and the change fits the project, or closed with the reason. What you
send is published under the same licence.

## A change

1. Install the requirements: `pip install -r requirements.txt -r requirements-dev.txt` (Python
   3.13).
2. Run the tests: `python3 -m pytest -q`.
3. Move `VERSION` by one step (`x.yy.z`) with every change.
4. Add one line to `CHANGELOG.md`.
5. Use invented data only. A game uses no names, drawings, sounds or program files of anybody else.
6. Words the person sees are in `hmgames/i18n/en.json` and `de.json`. Keep both in step.

How to add a game, and the checks CI runs, are in [docs/development.md](docs/development.md).
