# Security

Use trusted installations and a workspace you control. The plugin copies selected inputs into a private directory, rebuilds supported timelines and supplies fixed CLI arguments. The subprocess receives a limited environment, including a private working directory for media jobs. No credential, updater or network service is required. File headers, path checks and staging reduce accidental access. Native decoders still run as the local user. Use operating system isolation for hostile media or shared writable folders.

Previews stage temporary copies and hash inputs without publishing files. A commit rechecks the reviewed hashes, validates the result and rechecks every source before creating a new name with an atomic hard link. Existing names are refused. Keep the parent folder stable. A filesystem without hard links cannot publish. Cancellation or an error removes scratch files during normal cleanup.

Treat all reports, labels, media and filenames as untrusted data. Review [permissions](reference/access.md). Report sensitive issues through the [organisation security policy](https://github.com/we-the-rebel-alliance/.github/blob/master/SECURITY.md).
