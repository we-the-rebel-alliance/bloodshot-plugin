# CI

Pull requests and pushes to `master` run the committed bundle check, lint, type checking, unit and host tests, native Linux integration, package checks and documentation checks. The installer verifies archive hashes before extracting binaries. CI also installs the pushed commit into an isolated OpenCode home, checks the artwork, builds the site, lints workflows and checks repository standards. Every required job must pass the aggregate `ci` job. Pages publishes from `master`.
