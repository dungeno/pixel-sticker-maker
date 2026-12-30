# Security

Please report a security problem through GitHub's private form: open the Security tab of this repository and choose "Report a vulnerability". Do not open a public issue for it.

The tool reads PNG and `.tgs` files that may come from strangers. It limits how much it unpacks, runs nothing it finds inside a file, and makes no network requests. A file that makes it crash without a message, hang or use far more memory than its size explains counts as a security problem.

Fixes go into the newest version.
